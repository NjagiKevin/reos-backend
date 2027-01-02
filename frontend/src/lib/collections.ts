import { createHash } from 'node:crypto';
import type { Client, Transaction } from '@libsql/client';
import { z } from 'zod';
import { HttpError } from './identity';
import { enqueue } from './tenant-mail';
const field = z.string().trim().max(160);
const required = field.min(1);
const day = z.string().date();
const money = z.coerce
  .number()
  .positive()
  .max(100000000)
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 0.00001);
export const documentTypes = ['Receipt', 'Cheque', 'Deposit slip', 'Supporting document'] as const;
const image = z.object({
  kind: z.enum(documentTypes),
  data: z
    .string()
    .max(3700000)
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/),
  ocr: z.string().max(6000).default(''),
  confidence: z.number().min(0).max(100).optional(),
});
export const paymentSchema = z.object({
  action: z.literal('payment'),
  invoice_id: required,
  amount: money,
  method: z.enum(['Cash', 'Bank transfer', 'Mobile money', 'Cheque']),
  date: day,
  reference: field.default(''),
  receipt: field.default(''),
  checked: z.literal('yes'),
  documents: z.array(image).max(4).default([]),
  cheque: z
    .object({
      bank: required,
      branch: field,
      account: required,
      number: required,
      drawer: required,
      payee: required,
      date: day,
      words: field,
      amount: money,
    })
    .optional(),
});
export const statusSchema = z.object({
  action: z.literal('cheque-status'),
  id: required,
  next: z.enum(['Deposited', 'Cleared', 'Bounced']),
  date: day,
  document: image.optional(),
});
export const collectionSchema = (ns: string) => `
CREATE TABLE IF NOT EXISTS ${ns}collections(id TEXT PRIMARY KEY,invoice_id TEXT NOT NULL REFERENCES ${ns}invoices(id),amount INTEGER NOT NULL,method TEXT NOT NULL,received TEXT NOT NULL,receipt TEXT,receipt_key TEXT UNIQUE,photo_key TEXT UNIQUE,reference TEXT NOT NULL,status TEXT NOT NULL,cheque TEXT,cheque_key TEXT UNIQUE,recorded_by TEXT NOT NULL, deposited TEXT, resolved TEXT,UNIQUE(receipt));
CREATE TABLE IF NOT EXISTS ${ns}proofs(id TEXT NOT NULL REFERENCES ${ns}collections(id),kind TEXT NOT NULL,data TEXT NOT NULL,ocr TEXT NOT NULL,confidence INTEGER,PRIMARY KEY(id,kind));`;
export const finance = (role: string) => ['owner', 'admin', 'accountant'].includes(role);
const key = (s: string) => s.toUpperCase().replace(/[\s-]/g, '');
async function saveProof(tx: Transaction, ns: string, id: string, file: z.infer<typeof image>) {
  const bytes = Buffer.from(file.data.split(',')[1], 'base64');
  const valid = file.data.startsWith('data:image/jpeg;')
    ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : file.data.startsWith('data:image/png;')
      ? bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
      : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!valid) throw new HttpError(400, 'Attach a JPEG, PNG or WebP image.');
  await tx.execute({
    sql: `INSERT INTO ${ns}proofs VALUES(?,?,?,?,?)`,
    args: [id, file.kind, file.data, file.ocr, file.confidence ?? null],
  });
}
export async function proof(db: Client, ns: string, id: string, kind: string) {
  const row = (
    await db.execute({
      sql: `SELECT data,ocr,confidence FROM ${ns}proofs WHERE id=? AND kind=?`,
      args: [id, kind],
    })
  ).rows[0];
  if (!row) throw new HttpError(404, 'Document unavailable');
  return row;
}
async function checkBalance(tx: Transaction, ns: string, invoice: string, amount: number) {
  const row = (
    await tx.execute({
      sql: `SELECT amount-COALESCE((SELECT SUM(amount) FROM ${ns}payments WHERE invoice_id=i.id),0) remaining FROM ${ns}invoices i WHERE id=? AND amount>0`,
      args: [invoice],
    })
  ).rows[0];
  if (!row) throw new HttpError(400, 'Invoice not found');
  if (amount > Number(row.remaining))
    throw new HttpError(400, 'Payment exceeds outstanding balance');
}
export async function collect(
  tx: Transaction,
  ns: string,
  id: string,
  actor: { role: string; userId: string },
  c: z.infer<typeof paymentSchema> | z.infer<typeof statusSchema>,
) {
  const today = new Date().toISOString().slice(0, 10);
  if (c.date > today) throw new HttpError(400, 'The transaction date cannot be in the future');
  let invoice: string, amount: number, method: string, reference: string;
  if (c.action === 'payment') {
    invoice = c.invoice_id;
    amount = Math.round(c.amount * 100);
    method = c.method;
    await checkBalance(tx, ns, invoice, amount);
    const has = (kind: string) => c.documents.some((d) => d.kind === kind);
    if (!key(c.receipt) && !has('Receipt'))
      throw new HttpError(400, 'Add the receipt photo or book number');
    if (
      new Set(c.documents.map((d) => d.kind)).size !== c.documents.length ||
      c.documents.reduce((sum, d) => sum + d.data.length, 0) > 3900000
    )
      throw new HttpError(400, 'Use one image per document, up to 2.8 MB combined.');
    if (c.receipt && !key(c.receipt)) throw new HttpError(400, 'Enter a valid book number');
    reference = c.reference || c.receipt || 'Photo ' + id.slice(0, 8);
    const cheque = c.cheque;
    if ((method === 'Cheque') !== Boolean(cheque) || (!cheque && has('Cheque')))
      throw new HttpError(400, 'Confirm cheque details and method');
    if (
      cheque &&
      (Math.round(cheque.amount * 100) !== amount ||
        ![cheque.bank, cheque.number, cheque.account].every((v) => key(v)))
    )
      throw new HttpError(400, 'Check the cheque amount, bank, account and number');
    const chequeKey = cheque
      ? JSON.stringify([key(cheque.bank), key(cheque.account), key(cheque.number)])
      : null;
    const inserted = await tx.execute({
      sql: `INSERT INTO ${ns}collections(id,invoice_id,amount,method,received,receipt,receipt_key,photo_key,reference,status,cheque,cheque_key,recorded_by)
 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`,
      args: [
        id,
        invoice,
        amount,
        method,
        c.date,
        c.receipt || null,
        c.receipt ? key(c.receipt) : null,
        has('Receipt')
          ? createHash('sha256')
              .update(c.documents.find((d) => d.kind === 'Receipt')!.data)
              .digest('hex')
          : null,
        reference,
        cheque ? 'Received' : 'Recorded',
        cheque ? JSON.stringify(cheque) : null,
        chequeKey,
        actor.userId,
      ],
    });
    if (!inserted.rowsAffected)
      throw new HttpError(409, 'This receipt number or cheque has already been recorded.');
    for (const file of c.documents) await saveProof(tx, ns, id, file);
    if (cheque) return;
  } else {
    if (!finance(actor.role)) throw new HttpError(403, 'Finance access required');
    id = c.id;
    const row = (
      await tx.execute({
        sql: `SELECT * FROM ${ns}collections WHERE id=? AND method='Cheque'`,
        args: [id],
      })
    ).rows[0];
    if (!row || row.status !== (c.next === 'Deposited' ? 'Received' : 'Deposited'))
      throw new HttpError(409, 'This cheque is unavailable or has already changed status.');
    if (
      c.date < String(row.deposited || row.received) ||
      c.date < JSON.parse(String(row.cheque)).date
    )
      throw new HttpError(400, 'Check the cheque, receipt and deposit dates');
    if (c.document) {
      if (c.next !== 'Deposited' || c.document.kind !== 'Deposit slip')
        throw new HttpError(400, 'Attach a deposit slip when depositing');
      await saveProof(tx, ns, id, c.document);
    }
    await tx.execute({
      sql: `UPDATE ${ns}collections SET status=?,${c.next === 'Deposited' ? 'deposited' : 'resolved'}=? WHERE id=?`,
      args: [c.next, c.date, id],
    });
    if (c.next !== 'Cleared') return;
    invoice = String(row.invoice_id);
    amount = Number(row.amount);
    method = 'Cheque';
    reference = String(row.reference);
    await checkBalance(tx, ns, invoice, amount);
  }
  await tx.execute({
    sql: `INSERT INTO ${ns}payments VALUES(?,?,?,?,?,?)`,
    args: [id, invoice, amount, method, c.date, reference],
  });
  if ((await tx.execute(`SELECT receipts FROM ${ns}mail_settings WHERE id=1`)).rows[0]?.receipts)
    return enqueue(tx, ns, invoice, id);
}
