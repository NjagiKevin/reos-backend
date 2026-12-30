import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { Client } from '@libsql/client';

function sender() {
  return process.env.EMAIL_FROM?.trim().replace(/^"(.+)"$/, '$1');
}
function mailKey() {
  return process.env.RESEND_API_KEY?.trim().replace(/^["'](.+)["']$/, '$1');
}
export function senderMode() {
  if (!sender() || !mailKey()) return 'unconfigured';
  return /@resend\.dev\s*>?$/i.test(sender()!) ? 'test-only' : 'custom-sender';
}

// Never store provider response bodies. They can include the account email or credentials.
export class MailFailure extends Error {}
async function rejection(response: Response) {
  const body = await response.json().catch(() => null);
  const message = String(body?.message || '');
  if (response.status === 403 && /only send testing emails|only send test emails/i.test(message))
    return 'Resend only allows the account email with this test sender. Verify a sending domain and update EMAIL_FROM.';
  if (response.status === 403 && /domain.*not verified|verify a domain/i.test(message))
    return 'Verify the sending domain in Resend and check EMAIL_FROM.';
  if (response.status === 401 || /invalid_api_key|missing_api_key/.test(String(body?.name)))
    return 'Resend rejected the API key. Check RESEND_API_KEY.';
  if (response.status === 403)
    return 'Resend denied sending. Check sender verification and API key permissions.';
  if (response.status === 429)
    return 'Resend rate or sending quota reached. Check the quota before retrying.';
  if (response.status === 400 || response.status === 422)
    return 'Resend rejected the message. Check the sender and recipient addresses.';
  return 'Resend returned HTTP ' + response.status + '. Check provider logs before resending.';
}

export async function sendMail(
  to: string,
  subject: string,
  text: string,
  options?: { id: string; html: string; attachments: { filename: string; content: string }[] },
) {
  if (
    process.env.LANAI_TEST_MODE === '1' &&
    !process.env.TURSO_DATABASE_URL &&
    !process.env.RESEND_API_KEY
  ) {
    const dir = process.env.REOS_DATA_DIR || path.join(process.cwd(), 'data');
    await mkdir(dir, { recursive: true });
    await appendFile(
      path.join(/* turbopackIgnore: true */ dir, 'mailbox.jsonl'),
      JSON.stringify({ to, subject, text, ...options, time: new Date() }) + '\n',
      { mode: 0o600 },
    );
    return 'local';
  }
  const key = mailKey(),
    from = sender();
  if (!key || !from)
    throw new MailFailure('Configure EMAIL_FROM and RESEND_API_KEY before sending.');
  const submit = () =>
    fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        ...(options ? { 'Idempotency-Key': options.id } : {}),
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text,
        html: options?.html,
        attachments: options?.attachments,
      }),
      signal: AbortSignal.timeout(10000),
    });
  let r = await submit();
  // Keep the same message and idempotency key on provider throttling.
  if (options && r.status === 429) {
    const delay = Number(r.headers.get('retry-after') || 1);
    if (delay >= 0 && delay <= 10) {
      await new Promise((resolve) => setTimeout(resolve, Math.max(1, delay) * 1000));
      r = await submit();
    }
  }
  if (!r.ok) throw new MailFailure(await rejection(r));
  if (options) {
    const { id } = await r.json();
    if (typeof id !== 'string' || !id) throw Error('Missing delivery ID');
    return id as string;
  }
  return 'sent';
}
export async function notifyDemo(db: Client, id: number) {
  const request = (await db.execute({ sql: 'SELECT * FROM demo_requests WHERE id=?', args: [id] }))
    .rows[0];
  if (!request) return;
  const status = await sendMail(
    'kamaunjagi97@gmail.com',
    'Lanai demo request #' + id,
    [
      'Name: ' + request.name,
      'Email: ' + request.email,
      'Organization: ' + request.organization,
      'Units: ' + request.units,
      'Requested (UTC): ' + request.created_at,
    ].join('\n'),
  );
  await db.execute({
    sql: 'INSERT OR REPLACE INTO demo_delivery VALUES (?,?,CURRENT_TIMESTAMP)',
    args: [id, status],
  });
}

export async function deliveryStatus(id: string) {
  const response = await fetch('https://api.resend.com/emails/' + encodeURIComponent(id), {
    headers: { Authorization: 'Bearer ' + mailKey() },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Error('Delivery lookup failed');
  const { last_event } = await response.json();
  if (['delivered', 'opened', 'clicked'].includes(last_event)) return 'Delivered';
  if (['failed', 'bounced', 'complained', 'suppressed', 'canceled'].includes(last_event))
    return 'Failed';
  return 'Sent';
}
