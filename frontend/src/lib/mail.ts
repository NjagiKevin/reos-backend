import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { Client } from '@libsql/client';

export async function sendMail(to: string, subject: string, text: string) {
  if (
    process.env.LANAI_TEST_MODE === '1' &&
    !process.env.TURSO_DATABASE_URL &&
    !process.env.RESEND_API_KEY
  ) {
    const dir = process.env.REOS_DATA_DIR || path.join(process.cwd(), 'data');
    await mkdir(dir, { recursive: true });
    await appendFile(
      path.join(/* turbopackIgnore: true */ dir, 'mailbox.jsonl'),
      JSON.stringify({ to, subject, text, time: new Date() }) + '\n',
      { mode: 0o600 },
    );
    return 'local';
  }
  const key = process.env.RESEND_API_KEY,
    from = process.env.EMAIL_FROM;
  if (!key || !from) throw Error('Mail sender missing');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, text }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw Error('Mail delivery failed');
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
