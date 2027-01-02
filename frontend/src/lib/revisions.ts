import type { Transaction, InValue } from '@libsql/client';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { HttpError } from './identity';
import { fields, editable, allowed, financial, choices, type Entity } from './revision-fields';

export const revision = z.object({
  action: z.literal('revise'),
  entity: z.custom<Entity>((s) => typeof s === 'string' && Object.hasOwn(fields, s)),
  id: z.string().min(1),
  reverse: z.boolean().default(false),
  reason: z.string().trim().max(250).default(''),
  original: z.record(z.union([z.string(), z.number(), z.null()])),
  values: z.record(z.string()).default({}),
});
const money = z.coerce
  .number()
  .positive()
  .max(100000000)
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 0.00001)
  .transform((n) => Math.round(n * 100));
const validators: Record<string, z.ZodTypeAny> = {
  amount: money,
  rent: money,
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(50),
  terms: z.string().trim().min(1).max(30000),
  reference: z.string().trim().min(1).max(160),
  ...Object.fromEntries(['start', 'end', 'date', 'due'].map((k) => [k, z.string().date()])),
  ...Object.fromEntries(
    Object.entries(choices).map(([k, list]) => [k, z.string().refine((v) => list.includes(v))]),
  ),
};
export async function audit(
  tx: Transaction,
  ns: string,
  actor: { userId: string; userName: string },
  entity: string,
  id: string,
  before: unknown,
  after: unknown,
  reason: string,
  reverse = false,
) {
  await tx.execute({
    sql: `INSERT INTO ${ns}revisions VALUES(?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)`,
    args: [
      randomUUID(),
      entity,
      id,
      actor.userId,
      actor.userName,
      reverse ? 'Reverse' : 'Edit',
      reason,
      JSON.stringify(before),
      JSON.stringify(after),
    ],
  });
}
export async function revise(
  tx: Transaction,
  ns: string,
  actor: { role: string; userId: string; userName: string },
  c: z.infer<typeof revision>,
) {
  const { entity, id, reverse, reason } = c;
  if (!allowed(actor.role, entity)) throw new HttpError(403, 'Insufficient edit permissions');
  const run = (sql: string, ...args: InValue[]) => tx.execute({ sql, args });
  const one = async (sql: string, ...args: InValue[]) => (await run(sql, ...args)).rows[0];
  const fail = (message: string): never => {
    throw new HttpError(409, message);
  };
  if (reverse && !financial(entity)) fail('This record cannot be reversed');
  if (financial(entity) && !reason) fail('Enter a reason for the change');
  const before = await one(`SELECT * FROM ${ns}${entity} WHERE id=?`, id);
  if (!before || (financial(entity) && !before.amount)) fail('Record unavailable');
  if (entity === 'expenses' && (await one(`SELECT id FROM ${ns}vouchers WHERE expense_id=?`, id)))
    fail('Paid voucher expenses are locked');
  if (entity === 'leases' && (await one(`SELECT id FROM ${ns}signed_leases WHERE lease_id=?`, id)))
    fail('Signed leases are locked');
  if (entity === 'vouchers') {
    if (before.status !== 'Pending' || (await one(`SELECT id FROM ${ns}reviews WHERE id=?`, id)))
      fail('Reviewed vouchers are locked');
    before.supplier_id =
      (await one(`SELECT supplier_id FROM ${ns}voucher_suppliers WHERE id=?`, id))?.supplier_id ??
      '';
  }
  if (entity === 'expenses' || entity === 'vouchers')
    before.expense_type =
      (await one(`SELECT expense_type FROM ${ns}expense_types WHERE id=?`, id))?.expense_type ??
      null;
  const keys = editable(entity, before);
  const changes: Record<string, InValue> = {};
  for (const k of keys) {
    if ((before[k] ?? '') !== (c.original[k] ?? ''))
      fail('Record changed. Reopen it and try again.');
    if (entity === 'units' && k === 'status') {
      const status = c.values.status;
      if (status !== before.status) {
        const switching =
          (before.status === 'Available' && status === 'Non-lettable') ||
          (before.status === 'Non-lettable' && status === 'Available');
        if (!switching || (await one(`SELECT id FROM ${ns}tenants WHERE unit_id=?`, id)))
          fail('Only unoccupied units can change letting status.');
      }
      changes.status = status;
      continue;
    }
    if (entity === 'units' && k === 'rent' && c.values.status === 'Non-lettable') {
      if (c.values.rent) fail('Non-lettable units cannot have rent.');
      changes.rent = 0;
      continue;
    }
    if (!reverse)
      changes[k] = (validators[k] ?? z.string().trim().min(1).max(250)).parse(c.values[k]);
  }
  if (reverse) changes.amount = 0;
  if (entity === 'tenants' && String(changes.end) <= String(changes.start))
    fail('Lease end must follow start date');
  if (
    entity === 'units' &&
    (await one(
      `SELECT id FROM ${ns}units WHERE property_id=? AND name=? AND id<>?`,
      before.property_id,
      changes.name,
      id,
    ))
  )
    fail('Unit name already exists');
  if (entity === 'payments' || entity === 'invoices') {
    const invoice = entity === 'payments' ? before.invoice_id : id;
    if (
      await one(
        `SELECT id FROM ${ns}deliveries WHERE invoice_id=? AND status IN ('Pending','Sending')`,
        invoice,
      )
    )
      fail('Wait for outstanding email delivery before changing this invoice or payment');
    const paid = Number(
      (
        await one(
          `SELECT SUM(amount) total FROM ${ns}payments WHERE invoice_id=? AND id<>?`,
          invoice,
          entity === 'payments' ? id : '',
        )
      ).total,
    );
    const pending = Number(
      (
        await one(
          `SELECT SUM(amount) total FROM ${ns}collections WHERE invoice_id=? AND status IN ('Received','Deposited') AND method='Cheque'`,
          invoice,
        )
      ).total,
    );
    if (entity === 'invoices') {
      if (Number(changes.amount) < paid + pending)
        fail('Amount cannot be below payments and pending cheques');
      if (
        !reverse &&
        String(changes.due).slice(0, 7) !== String(before.due).slice(0, 7) &&
        (await one(`SELECT id FROM ${ns}rent_runs WHERE id=?`, id))
      )
        fail('Scheduled invoices must stay in their billing month');
    } else {
      if (!reverse) {
        if (before.method === 'Cheque') fail('Reverse a cleared cheque to correct it');
        if (String(changes.date) > new Date().toISOString().slice(0, 10))
          fail('Future payment dates are not allowed');
        if (
          paid + pending + Number(changes.amount) >
          Number((await one(`SELECT amount FROM ${ns}invoices WHERE id=?`, invoice)).amount)
        )
          fail('Payment exceeds outstanding balance');
        await run(
          `UPDATE ${ns}collections SET amount=?,received=?,reference=? WHERE id=?`,
          changes.amount,
          changes.date,
          changes.reference,
          id,
        );
      } else await run(`UPDATE ${ns}collections SET status='Reversed' WHERE id=?`, id);
    }
  }
  if (changes.expense_type)
    await run(
      `INSERT INTO ${ns}expense_types VALUES(?,?) ON CONFLICT(id) DO UPDATE SET expense_type=excluded.expense_type`,
      id,
      changes.expense_type,
    );
  const cols = Object.keys(changes).filter((k) => k !== 'expense_type');
  await run(
    `UPDATE ${ns}${entity} SET ${cols.map((k) => k + '=?').join(',')} WHERE id=?`,
    ...cols.map((k) => changes[k]),
    id,
  );
  await audit(tx, ns, actor, entity, id, before, { ...before, ...changes }, reason, reverse);
  return `${actor.userName} ${reverse ? 'reversed' : 'edited'} ${entity} / ${id}`;
}
