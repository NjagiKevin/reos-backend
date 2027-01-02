import type { Client, Transaction, Row } from '@libsql/client';
import { randomUUID } from 'node:crypto';
import { sendMail, deliveryStatus, MailFailure } from './mail';
import { HttpError } from './identity';
import { z } from 'zod';

export const mailSchema = (ns: string) => `
CREATE TABLE IF NOT EXISTS ${ns}mail_settings(id INTEGER PRIMARY KEY CHECK(id=1),receipts INTEGER,scheduled INTEGER,before_days INTEGER,after_days INTEGER,instructions TEXT,accent TEXT);
CREATE TABLE IF NOT EXISTS ${ns}drafts(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL REFERENCES ${ns}tenants(id),amount INTEGER,due TEXT,description TEXT);
CREATE TABLE IF NOT EXISTS ${ns}deliveries(id TEXT PRIMARY KEY,invoice_id TEXT REFERENCES ${ns}invoices(id),payment_id TEXT REFERENCES ${ns}payments(id),kind TEXT,recipient TEXT,status TEXT DEFAULT 'Pending',dedupe TEXT UNIQUE,provider TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,checked TEXT,claimed TEXT);
CREATE TABLE IF NOT EXISTS ${ns}delivery_errors(id TEXT PRIMARY KEY REFERENCES ${ns}deliveries(id),reason TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ${ns}delivery_status ON ${ns}deliveries(status,checked);`;

export async function enqueue(tx: Transaction, ns: string, invoice: string, payment?: string) {
  const id = randomUUID();
  const row = (
    await tx.execute({
      sql: `SELECT t.email FROM ${ns}invoices i JOIN ${ns}tenants t ON i.tenant_id=t.id WHERE i.id=? AND i.amount>0`,
      args: [invoice],
    })
  ).rows[0];
  if (!row) throw new HttpError(404, 'Invoice not found');
  if (!payment && !z.string().email().safeParse(row.email).success)
    throw new HttpError(400, 'A valid tenant email is required');
  await tx.execute({
    sql: `INSERT INTO ${ns}deliveries(id,invoice_id,payment_id,kind,recipient) VALUES(?,?,?,?,?)`,
    args: [id, invoice, payment || null, payment ? 'Receipt' : 'Invoice', row.email],
  });
  return id;
}

function formatMessage(r: Row, org: string) {
  const money = (v: unknown) => String(r.currency) + ' ' + (Number(v) / 100).toFixed(2);
  const receipt = r.kind === 'Receipt';
  const title = receipt ? 'Payment receipt' : r.kind === 'Reminder' ? 'Rent reminder' : 'Invoice';
  const items = [
    ['Invoice', r.invoice_id],
    ['Property', r.property],
    ['Unit', r.unit],
    ['Tenant', r.tenant],
    ['Description', r.description],
    ['Due date', r.due],
    ['Invoice total', money(r.amount)],
    ...(receipt
      ? [
          ...(r.receipt_no ? [['Receipt number', r.receipt_no]] : []),
          ['Payment received', money(r.received)],
          ['Paid on', r.paid_on],
          ['Method', r.method],
          ['Reference', r.reference],
        ]
      : []),
    ['Balance due', money(r.balance)],
    ...(r.instructions && Number(r.balance) > 0 ? [['Payment instructions', r.instructions]] : []),
  ].map(([k, v]) => [String(k), String(v)]);
  const subject = [org, title, r.invoice_id].join(' • ').replace(/[\r\n]/g, ' ');
  const text = [org, title, '', ...items.map(([k, v]) => k + ': ' + v), '', 'Thank you,', org].join(
    '\n',
  );
  const escape = (v: string) =>
    v
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('\n', '<br>');
  const accent = String(r.accent || '#11594b');
  const html = `<div style="max-width:570px;font:15px Arial;color:#193730;margin:auto"><header style="background:${accent};color:white;padding:22px"><strong>${escape(org)}</strong><h2>${title}</h2></header><table width="100%" cellpadding="10" style="border-collapse:collapse">${items.map(([k, v]) => `<tr style="border-bottom:1px solid #dae5e1"><td>${k}</td><td><b>${escape(v)}</b></td></tr>`).join('')}</table><p>Thank you,<br>${escape(org)}</p></div>`;
  return { subject, text, html, items, accent, title };
}

async function attachment(message: ReturnType<typeof formatMessage>, org: string) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF();
  const { accent, title, items } = message;
  function header() {
    pdf.setFillColor(accent).rect(0, 0, 210, 36, 'F');
    pdf
      .setTextColor('#ffffff')
      .setFontSize(12)
      .text(org.replace(/[\r\n]/g, ' '), 16, 13, { maxWidth: 178 });
    pdf.setFontSize(21).text(title, 16, 29);
  }
  header();
  let y = 51;
  for (const [label, value] of items) {
    pdf.setFontSize(11);
    const lines: string[] = pdf.splitTextToSize(value, 112);
    for (const [index, line] of lines.entries()) {
      if (y > 280) {
        pdf.addPage();
        header();
        y = 51;
      }
      if (!index) pdf.setTextColor(accent).text(label, 16, y);
      pdf.setTextColor('#193730').text(line, 79, y);
      y += 6;
    }
    y += 5;
  }
  return Buffer.from(pdf.output('arraybuffer')).toString('base64');
}

export async function deliver(db: Client, ns: string, org: string, id: string) {
  const claim = await db.execute({
    sql: `UPDATE ${ns}deliveries SET claimed=CURRENT_TIMESTAMP WHERE id=? AND status='Pending' AND claimed IS NULL RETURNING id`,
    args: [id],
  });
  if (!claim.rows.length) return;
  let reason = 'Could not prepare the email. Check the tenant and invoice details.';
  let status = 'Failed',
    provider: string | null = null;
  try {
    const r = (
      await db.execute({
        sql: `SELECT d.*,t.name tenant,t.email,u.name unit,p.name property,p.currency,i.amount,i.description,i.due,
 i.amount-COALESCE((SELECT sum(amount) FROM ${ns}payments WHERE invoice_id=i.id),0) balance,
 c.receipt receipt_no,a.amount received,a.date paid_on,a.method,a.reference,s.instructions,s.accent,s.before_days,s.after_days,s.scheduled
 FROM ${ns}deliveries d JOIN ${ns}invoices i ON i.id=d.invoice_id JOIN ${ns}tenants t ON t.id=i.tenant_id
 JOIN ${ns}units u ON u.id=t.unit_id JOIN ${ns}properties p ON p.id=u.property_id
 LEFT JOIN ${ns}payments a ON a.id=d.payment_id AND a.invoice_id=i.id LEFT JOIN ${ns}collections c ON c.id=a.id LEFT JOIN ${ns}mail_settings s ON s.id=1 WHERE d.id=?`,
        args: [id],
      })
    ).rows[0];
    if (!r || r.recipient !== r.email || !z.string().email().safeParse(r.email).success)
      throw new MailFailure('Tenant email is invalid or has changed. Check the tenant record.');
    const days =
      (Date.parse(String(r.due)) - Date.parse(new Date().toISOString().slice(0, 10))) / 86400000;
    if (
      (r.kind === 'Reminder' &&
        (!Number(r.balance) ||
          !days ||
          !(days === Number(r.before_days) || days === -Number(r.after_days)))) ||
      (r.dedupe && r.kind === 'Invoice' && (!r.scheduled || !Number(r.balance)))
    )
      status = 'Cancelled';
    else {
      const message = formatMessage(r, org);
      reason = 'Could not create the PDF attachment.';
      const content = await attachment(message, org);
      reason = 'No delivery confirmation from Resend. Check the provider logs before resending.';
      const response = await sendMail(String(r.email), message.subject, message.text, {
        html: message.html,
        id,
        attachments: [{ filename: r.kind + '-' + r.invoice_id + '.pdf', content }],
      });
      provider = response === 'local' ? null : response;
      status = 'Sent';
    }
  } catch (error) {
    status = 'Failed';
    if (error instanceof MailFailure) reason = error.message;
  }
  const update = {
    sql: `UPDATE ${ns}deliveries SET status=?,provider=?,checked=CURRENT_TIMESTAMP WHERE id=?`,
    args: [status, provider, id],
  };
  if (status === 'Failed') {
    await db.batch(
      [
        update,
        { sql: `INSERT OR REPLACE INTO ${ns}delivery_errors VALUES (?,?)`, args: [id, reason] },
      ],
      'write',
    );
  } else await db.execute(update);
  return status;
}

export async function runMail(db: Client, ns: string, org: string) {
  // Rent may already exist from a previous reminder run.
  await db.execute(`INSERT OR IGNORE INTO ${ns}deliveries(id,invoice_id,kind,recipient,dedupe)
 SELECT hex(randomblob(16)),i.id,'Invoice',t.email,i.id||'/scheduled'
 FROM ${ns}rent_runs r JOIN ${ns}invoices i ON i.id=r.id JOIN ${ns}tenants t ON t.id=i.tenant_id
 JOIN ${ns}units u ON u.id=t.unit_id JOIN ${ns}billing b ON b.id=u.property_id AND b.enabled=1
 JOIN ${ns}mail_settings s ON s.scheduled=1
 WHERE i.due=date('now') AND i.amount>COALESCE((SELECT sum(amount) FROM ${ns}payments WHERE invoice_id=i.id),0)
 AND NOT EXISTS(SELECT 1 FROM ${ns}deliveries d WHERE d.invoice_id=i.id AND d.kind='Invoice' AND d.status IN ('Pending','Sent','Delivered'))`);
  await db.execute(`INSERT OR IGNORE INTO ${ns}deliveries(id,invoice_id,kind,recipient,dedupe)
 SELECT hex(randomblob(16)),i.id,'Reminder',t.email,i.id||CASE WHEN i.due>date('now') THEN '/before' ELSE '/after' END
 FROM ${ns}mail_settings s JOIN ${ns}invoices i JOIN ${ns}tenants t ON t.id=i.tenant_id
 WHERE ((s.before_days>0 AND i.due=date('now','+'||s.before_days||' days')) OR
 (s.after_days>0 AND i.due=date('now','-'||s.after_days||' days')))
 AND i.amount>COALESCE((SELECT sum(amount) FROM ${ns}payments WHERE invoice_id=i.id),0)`);
  // Do not replay a potentially accepted request if a worker died during delivery.
  await db.execute(
    `UPDATE ${ns}deliveries SET status='Failed' WHERE status='Pending' AND claimed<datetime('now','-15 minutes')`,
  );
  const pending = await db.execute(
    `SELECT id FROM ${ns}deliveries WHERE status='Pending' AND claimed IS NULL ORDER BY rowid LIMIT 100`,
  );
  let failed = 0;
  for (const row of pending.rows) {
    if ((await deliver(db, ns, org, String(row.id))) === 'Failed') failed++;
  }
  if (failed) throw new Error('Tenant email delivery failed');
  const sent = await db.execute(
    `SELECT id,provider FROM ${ns}deliveries WHERE status='Sent' AND provider IS NOT NULL AND checked<datetime('now','-2 minutes') AND created>datetime('now','-3 days') ORDER BY checked LIMIT 100`,
  );
  for (const row of sent.rows) {
    const status = await deliveryStatus(String(row.provider)).catch(() => 'Sent');
    await db.execute({
      sql: `UPDATE ${ns}deliveries SET status=?,checked=CURRENT_TIMESTAMP WHERE id=? AND status='Sent'`,
      args: [status, row.id],
    });
  }
}
