import { revision, revise, audit } from './revisions';
import { senderMode } from './mail';
import {
  collect,
  collectionSchema,
  finance,
  paymentSchema,
  proof,
  statusSchema,
} from './collections';
import { expenseTypes } from './expense-options';
import { mailSchema, enqueue, deliver, runMail } from './tenant-mail';
import { connectStorage, sharedStorage } from './storage';
import type { Client, Transaction } from '@libsql/client';
import { randomUUID } from 'node:crypto';
import { HttpError, identity } from './identity';
import { z } from 'zod';
import { AsyncLocalStorage } from 'node:async_hooks';
const context = new AsyncLocalStorage<string>();
const globalDb = globalThis as unknown as {
  reosClients?: Map<string, Client>;
  reosInits?: Map<string, Promise<void>>;
};
function key() {
  const value = context.getStore();
  if (!value) throw new Error('Organization context required');
  return value;
}
function client() {
  const file = key();
  globalDb.reosClients ??= new Map();
  let db = globalDb.reosClients.get(file);
  if (!db) {
    db = connectStorage(file);
    globalDb.reosClients.set(file, db);
  }
  return db;
}
export function inOrganization<T>(file: string, work: () => Promise<T>) {
  if (!/^(reos-demo|org-[a-f0-9-]+)\.db$/.test(file))
    throw new Error('Invalid organization database');
  return context.run(file, work);
}
// The key comes from the membership lookup. Local files retain their original table names.
function prefix() {
  return sharedStorage() ? 'ws_' + key().slice(0, -3).replaceAll('-', '_') + '_' : '';
}
const schema = (
  ns: string,
) => `CREATE TABLE IF NOT EXISTS ${ns}properties(id TEXT PRIMARY KEY,name TEXT NOT NULL,address TEXT NOT NULL,currency TEXT NOT NULL DEFAULT 'USD',fee INTEGER NOT NULL DEFAULT 1500);
CREATE TABLE IF NOT EXISTS ${ns}units(id TEXT PRIMARY KEY,property_id TEXT NOT NULL REFERENCES ${ns}properties(id),name TEXT NOT NULL,type TEXT NOT NULL,rent INTEGER NOT NULL,status TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ${ns}tenants(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL,phone TEXT NOT NULL,unit_id TEXT UNIQUE REFERENCES ${ns}units(id),start TEXT NOT NULL,end TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ${ns}leases(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL REFERENCES ${ns}tenants(id),terms TEXT NOT NULL,details TEXT NOT NULL,prepared_by TEXT NOT NULL,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS ${ns}signed_leases(id TEXT PRIMARY KEY,lease_id TEXT NOT NULL REFERENCES ${ns}leases(id),file TEXT NOT NULL,uploaded_by TEXT NOT NULL,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS ${ns}invoices(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL REFERENCES ${ns}tenants(id),amount INTEGER NOT NULL,due TEXT NOT NULL,description TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ${ns}payments(id TEXT PRIMARY KEY,invoice_id TEXT NOT NULL REFERENCES ${ns}invoices(id),amount INTEGER NOT NULL,method TEXT NOT NULL,date TEXT NOT NULL,reference TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ${ns}expenses(id TEXT PRIMARY KEY,property_id TEXT NOT NULL REFERENCES ${ns}properties(id),category TEXT NOT NULL,description TEXT NOT NULL,amount INTEGER NOT NULL,date TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ${ns}vouchers(
 id TEXT PRIMARY KEY,property_id TEXT NOT NULL REFERENCES ${ns}properties(id),
 payee TEXT NOT NULL,category TEXT NOT NULL,description TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),
 date TEXT NOT NULL,prepared_by TEXT NOT NULL,prepared_id TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Paid','Cancelled')),
 expense_id TEXT UNIQUE REFERENCES ${ns}expenses(id),method TEXT,reference TEXT,paid_on TEXT,
 closed_by TEXT,closed_id TEXT,closed_at TEXT,
 CHECK((status='Paid')=(expense_id IS NOT NULL)),
 UNIQUE(property_id,method,reference));
CREATE TABLE IF NOT EXISTS ${ns}suppliers(
 id TEXT PRIMARY KEY,property_id TEXT NOT NULL REFERENCES ${ns}properties(id),name TEXT NOT NULL COLLATE NOCASE,category TEXT NOT NULL,phone TEXT NOT NULL,email TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,UNIQUE(property_id,name));
CREATE TABLE IF NOT EXISTS ${ns}voucher_suppliers(id TEXT PRIMARY KEY REFERENCES ${ns}vouchers(id),supplier_id TEXT NOT NULL REFERENCES ${ns}suppliers(id));
CREATE TABLE IF NOT EXISTS ${ns}reviews(id TEXT PRIMARY KEY REFERENCES ${ns}vouchers(id),decision TEXT NOT NULL CHECK(decision IN ('Approved','Rejected')),reviewer TEXT NOT NULL,reviewer_id TEXT NOT NULL,reviewed_at TEXT NOT NULL,note TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ${ns}voucher_signatures(id TEXT PRIMARY KEY REFERENCES ${ns}reviews(id),signer_id TEXT NOT NULL,signer TEXT NOT NULL,signed_at TEXT NOT NULL,ink TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ${ns}expense_types(id TEXT PRIMARY KEY,expense_type TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ${ns}billing(id TEXT PRIMARY KEY REFERENCES ${ns}properties(id),enabled INTEGER NOT NULL,day INTEGER NOT NULL,starts TEXT NOT NULL,last_run TEXT);
CREATE TABLE IF NOT EXISTS ${ns}rent_runs(id TEXT PRIMARY KEY REFERENCES ${ns}invoices(id),tenant_id TEXT NOT NULL REFERENCES ${ns}tenants(id),period TEXT NOT NULL,UNIQUE(tenant_id,period));
CREATE TABLE IF NOT EXISTS ${ns}maintenance(id TEXT PRIMARY KEY,unit_id TEXT NOT NULL REFERENCES ${ns}units(id),title TEXT NOT NULL,priority TEXT NOT NULL,status TEXT NOT NULL,date TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ${ns}leads(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL,interest TEXT NOT NULL,status TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ${ns}revisions(id TEXT PRIMARY KEY,entity TEXT,record_id TEXT,actor_id TEXT,actor TEXT,operation TEXT,reason TEXT,before_json TEXT,after_json TEXT,created TEXT);
CREATE INDEX IF NOT EXISTS ${ns}revision_lookup ON ${ns}revisions(entity,record_id);
CREATE TABLE IF NOT EXISTS ${ns}activity(id TEXT PRIMARY KEY,message TEXT NOT NULL,date TEXT NOT NULL);
${collectionSchema(ns)}
${mailSchema(ns)}`;
async function init() {
  const db = client();
  const ns = prefix();
  await db.executeMultiple(schema(ns));
  if (
    process.env.TURSO_DATABASE_URL ||
    process.env.LANAI_TEST_MODE !== '1' ||
    key() !== 'reos-demo.db'
  )
    return;
  const found = await db.execute(`SELECT id FROM ${ns}properties LIMIT 1`);
  if (found.rows.length) return;
  const tx = await db.transaction('write');
  try {
    await tx.execute({
      sql: `INSERT OR IGNORE INTO ${ns}properties VALUES (?,?,?,?,?)`,
      args: [
        'watifa',
        'Watifa Apartments',
        'Residential portfolio · Lanai Property Managers',
        'USD',
        1500,
      ],
    });
    const units = [
      ['001', 'One bedroom', 100000, 'Available'],
      ['002', 'One bedroom', 0, 'Non-lettable'],
      ['003', 'One bedroom', 100000, 'Occupied'],
      ['004', 'One bedroom', 100000, 'Occupied'],
      ['101', 'One bedroom', 100000, 'Available'],
      ['102', 'One bedroom', 100000, 'Occupied'],
      ['103', 'One bedroom', 100000, 'Available'],
      ['104', 'One bedroom', 100000, 'Available'],
      ['201', 'Two bedroom', 180000, 'Occupied'],
      ['202', 'Two bedroom', 200000, 'Occupied'],
      ['301', 'Two bedroom', 150000, 'Occupied'],
      ['302', 'Two bedroom', 150000, 'Occupied'],
    ];
    for (const u of units)
      await tx.execute({
        sql: `INSERT INTO ${ns}units VALUES (?,?,?,?,?,?)`,
        args: [u[0], 'watifa', ...u],
      });
    const people = [
      ['003', 'Wol Agany', 100000, 'Cash'],
      ['004', 'Bak Deng', 100000, 'Cash'],
      ['102', 'Victor', 100000, 'Bank transfer'],
      ['201', 'Adut Henry', 180000, 'Bank transfer'],
      ['202', 'Majok', 200000, 'Cash'],
      ['301', 'Tarig', 150000, 'Bank transfer'],
      ['302', 'Ahmed', 150000, 'Bank transfer'],
    ];
    for (const [i, p] of people.entries()) {
      const id = `tenant-${p[0]}`,
        invoice = `INV-2026-${String(i + 1).padStart(3, '0')}`;
      await tx.execute({
        sql: `INSERT INTO ${ns}tenants VALUES (?,?,?,?,?,?,?)`,
        args: [
          id,
          p[1],
          `${String(p[1]).toLowerCase().replaceAll(' ', '.')}@example.com`,
          '',
          p[0],
          '2026-12-01',
          '2027-11-30',
        ],
      });
      await tx.execute({
        sql: `INSERT INTO ${ns}invoices VALUES (?,?,?,?,?)`,
        args: [invoice, id, p[2], '2026-12-01', 'December rent'],
      });
      await tx.execute({
        sql: `INSERT INTO ${ns}payments VALUES (?,?,?,?,?,?)`,
        args: [randomUUID(), invoice, p[2], p[3], '2026-12-20', `DEMO-${i + 1}`],
      });
    }
    const costs = [
      ['Tokens', 'Whole month', 160000],
      ['Garbage collection', 'Monthly collection', 3500],
      ['Water trips', '10 trips at $24', 24000],
      ['Sewage', 'One service', 6000],
      ['Caretaker', 'Monthly payment', 10000],
      ['Cleaners', 'One cleaner', 8000],
      ['Detergents', 'Cleaning supplies', 3400],
      ['Security', 'Two guards', 30000],
      ['Food', 'Caretaker and cleaner', 5000],
      ['Security water', 'Water', 900],
      ['CCTV certificate', 'Legal fees', 9100],
      ['Airtime', 'Watifa airtime', 700],
    ];
    for (const c of costs)
      await tx.execute({
        sql: `INSERT INTO ${ns}expenses VALUES (?,?,?,?,?,?)`,
        args: [randomUUID(), 'watifa', ...c, '2026-12-20'],
      });
    await tx.execute({
      sql: `INSERT INTO ${ns}maintenance VALUES (?,?,?,?,?,?)`,
      args: [
        randomUUID(),
        '103',
        'Prepare vacant unit for viewing',
        'Normal',
        'Open',
        '2026-12-29',
      ],
    });
    await tx.execute({
      sql: `INSERT INTO ${ns}leads VALUES (?,?,?,?,?)`,
      args: [randomUUID(), 'Alex Morgan', 'alex@example.com', 'One bedroom', 'New'],
    });
    await tx.execute({
      sql: `INSERT INTO ${ns}activity VALUES (?,?,?)`,
      args: [randomUUID(), 'Demo workspace created', new Date().toISOString()],
    });
    await tx.commit();
  } catch (e) {
    await tx.rollback();
    throw e;
  } finally {
    tx.close();
  }
}
export async function database() {
  globalDb.reosInits ??= new Map();
  const file = key();
  if (!globalDb.reosInits.has(file))
    globalDb.reosInits.set(
      file,
      init().catch((e) => {
        globalDb.reosInits?.delete(file);
        throw e;
      }),
    );
  await globalDb.reosInits.get(file);
  return client();
}
export async function signedLease(id: string) {
  const result = await (
    await database()
  ).execute({ sql: `SELECT file FROM ${prefix()}signed_leases WHERE id=?`, args: [id] });
  if (!result.rows.length) throw new HttpError(404, 'Signed copy unavailable');
  return result.rows[0];
}
export async function getProof(id: string, kind: string) {
  return proof(await database(), prefix(), id, kind);
}
export async function snapshot(role: string, propertyId?: string) {
  const db = await database();
  const ns = prefix();
  const names = [
    'properties',
    'units',
    'tenants',
    'invoices',
    'payments',
    'collections',
    'leases',
    'signed_leases',
    'expenses',
    'vouchers',
    'suppliers',
    'voucher_suppliers',
    'reviews',
    'billing',
    'rent_runs',
    'maintenance',
    'leads',
    'activity',
    'revisions',
    'drafts',
    'mail_settings',
    'deliveries',
  ];
  // Read the complete tenant snapshot in one Turso round trip.
  const results = await db.batch(
    names.map((name) =>
      name === 'revisions'
        ? ['owner', 'admin'].includes(role)
          ? `SELECT id,entity,record_id,actor,operation,reason,created,json_extract(before_json,'$.amount') previous_amount,json_extract(after_json,'$.amount') new_amount FROM ${ns}revisions ORDER BY rowid DESC LIMIT 100`
          : 'SELECT 1 WHERE 0'
        : name === 'invoices' || name === 'payments'
          ? `SELECT * FROM ${ns}${name} WHERE amount>0`
          : name === 'leases' || name === 'signed_leases'
            ? ['owner', 'admin', 'editor'].includes(role)
              ? name === 'leases'
                ? `SELECT * FROM ${ns}leases ORDER BY rowid DESC`
                : `SELECT id,lease_id,uploaded_by,created FROM ${ns}signed_leases ORDER BY rowid`
              : 'SELECT 1 WHERE 0'
            : name === 'collections'
              ? `SELECT c.id,c.invoice_id,c.amount,c.method,c.received,c.receipt,c.reference,c.status,c.deposited,c.resolved,
      ${finance(role) ? 'c.cheque,' : ''}(SELECT group_concat(kind) FROM ${ns}proofs WHERE id=c.id) docs
      FROM ${ns}collections c`
              : name === 'reviews'
                ? `SELECT r.*,s.signer,s.signed_at,s.ink FROM ${ns}reviews r LEFT JOIN ${ns}voucher_signatures s ON s.id=r.id`
                : name === 'vouchers' || name === 'expenses'
                  ? `SELECT v.*,t.expense_type${name === 'vouchers' ? `, (SELECT id FROM ${ns}revisions WHERE entity='vouchers' AND record_id=v.id ORDER BY rowid DESC LIMIT 1) revision_id` : ''} FROM ${ns}${name} v LEFT JOIN ${ns}expense_types t ON t.id=v.id WHERE v.amount>0`
                  : name === 'deliveries'
                    ? `SELECT d.id,d.invoice_id,d.payment_id,d.kind,d.recipient,d.status,d.created,e.reason FROM ${ns}deliveries d LEFT JOIN ${ns}delivery_errors e ON e.id=d.id ORDER BY d.rowid DESC`
                    : `SELECT * FROM ${ns}${name}`,
    ),
    'read',
  );
  const data = Object.fromEntries(names.map((name, i) => [name, results[i].rows]));
  if (role === 'landlord') {
    const scoped: typeof data = {};
    for (const name of names) scoped[name] = [];
    if (!propertyId) return scoped;
    for (const name of ['properties', 'units', 'expenses'])
      scoped[name] = data[name].filter(
        (r) => (name === 'properties' ? r.id : r.property_id) === propertyId,
      );
    const ids = (name: string) => new Set(scoped[name].map((r) => r.id));
    const units = ids('units');
    scoped.tenants = data.tenants
      .filter((r) => units.has(r.unit_id))
      .map((r) => ({ ...r, email: '', phone: '' }));
    const tenants = ids('tenants');
    scoped.invoices = data.invoices.filter((r) => tenants.has(r.tenant_id));
    const invoices = ids('invoices');
    scoped.payments = data.payments
      .filter((r) => invoices.has(r.invoice_id))
      .map((r) => ({ ...r, reference: 'Private' }));
    scoped.maintenance = data.maintenance.filter((r) => units.has(r.unit_id));
    return scoped;
  }
  if (role === 'caretaker')
    for (const k of [
      'vouchers',
      'reviews',
      'expenses',
      'suppliers',
      'voucher_suppliers',
      'mail_settings',
      'activity',
      'leads',
      'deliveries',
      'drafts',
    ])
      data[k] = [];
  return { ...data, mail_runtime: [{ id: 'sender', mode: senderMode() }] };
}
const text = z.string().trim().min(1).max(250),
  date = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(
      (s) => !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s,
      'Invalid date',
    ),
  amount = z.coerce
    .number()
    .positive()
    .max(100000000)
    .refine(
      (n) => Math.abs(n * 100 - Math.round(n * 100)) < 0.00001,
      'Use at most two decimal places',
    );
const commands = z.discriminatedUnion('action', [
  revision,
  z.object({ action: z.literal('property'), name: text, address: text }),
  z.object({
    action: z.literal('unit'),
    property_id: text,
    name: text,
    type: z.enum(['One bedroom', 'Two bedroom', 'Studio', 'Three bedroom', 'Other']),
    non_lettable: z.literal('yes').optional(),
    rent: amount.optional(),
  }),
  z.object({
    action: z.literal('tenant'),
    name: text,
    email: z.string().email(),
    phone: z.string().max(50),
    unit_id: text,
    start: date,
    end: date,
  }),
  z.object({
    action: z.literal('mail-settings'),
    receipts: z.boolean(),
    scheduled: z.boolean(),
    before_days: z.number().int().min(0).max(30),
    after_days: z.number().int().min(0).max(30),
    instructions: z.string().trim().max(500),
    accent: z.string().regex(/^#[a-f0-9]{6}$/i),
  }),
  z.object({ action: z.literal('send-invoice'), id: text }),
  z.object({ action: z.literal('send-receipt'), id: text }),
  z.object({ action: z.literal('discard-draft'), id: text }),
  z.object({
    action: z.literal('invoice'),
    mode: z.enum(['draft', 'send', 'save']).default('save'),
    tenant_id: text,
    amount,
    due: date,
    description: text,
  }),
  z.object({
    action: z.literal('lease'),
    tenant_id: text,
    terms: z.string().trim().min(1).max(30000),
    landlord: text,
  }),
  z.object({
    action: z.literal('signed-lease'),
    expected_terms: z.string().max(30000).optional(),
    lease_id: text,
    file: z
      .string()
      .max(3800000)
      .regex(/^data:(application\/pdf|image\/(jpeg|png|webp));base64,[A-Za-z0-9+/]+=*$/),
  }),
  paymentSchema,
  statusSchema,
  z.object({
    action: z.literal('supplier'),
    id: text.optional(),
    property_id: text,
    name: text,
    category: text,
    phone: z.string().trim().max(60).default(''),
    email: z.union([z.literal(''), z.string().trim().email().max(254)]).default(''),
  }),
  z.object({ action: z.literal('supplier-status'), id: text, active: z.boolean() }),
  z.object({
    action: z.literal('review'),
    revision_id: z.string().default(''),
    id: text,
    decision: z.enum(['Approved', 'Rejected']),
    signature: z.string().trim().max(100).optional(),
    ink: z.string().max(32000).optional(),
    note: z.string().trim().max(250).default(''),
  }),
  z.object({
    action: z.literal('billing'),
    property_id: text,
    enabled: z.boolean(),
    day: z.coerce.number().int().min(1).max(28),
  }),
  z.object({ action: z.literal('bill-now'), property_id: text }),
  z.object({
    action: z.literal('voucher'),
    supplier_id: z.string().optional(),
    property_id: text,
    payee: text,
    category: text,
    expense_type: z.enum(expenseTypes).default('Operating'),
    description: text,
    amount: amount.refine((n) => n >= 0.01),
    date,
  }),
  z.object({
    action: z.literal('settle'),
    id: text,
    method: z.enum(['Cash', 'Bank transfer', 'Mobile money', 'Cheque']),
    reference: text,
    date: date.refine(
      (d) => d <= new Date().toISOString().slice(0, 10),
      'Payment date cannot be in the future',
    ),
  }),
  z.object({ action: z.literal('cancel-voucher'), id: text }),
  z.object({
    action: z.literal('expense'),
    property_id: text,
    category: text,
    expense_type: z.enum(expenseTypes).default('Operating'),
    description: text,
    amount,
    date,
  }),
  z.object({
    action: z.literal('maintenance'),
    unit_id: text,
    title: text,
    priority: z.enum(['Low', 'Normal', 'Urgent']),
  }),
  z.object({
    action: z.literal('resolve'),
    id: text,
    status: z.enum(['Open', 'In progress', 'Resolved']),
  }),
  z.object({ action: z.literal('lead'), name: text, email: z.string().email(), interest: text }),
  z.object({
    action: z.literal('lead-status'),
    id: text,
    status: z.enum(['New', 'Contacted', 'Viewing', 'Converted']),
  }),
  z.object({ action: z.literal('fee'), property_id: text, fee: z.coerce.number().min(0).max(100) }),
]);
export async function mutate(
  input: unknown,
  actor: { name: string; userId: string; userName: string; role: string },
) {
  const command = commands.parse(input);
  const db = await database();
  const ns = prefix();
  const tx = await db.transaction('write');
  const id =
    command.action === 'voucher' ? 'PV-' + randomUUID().slice(0, 8).toUpperCase() : randomUUID();
  let delivery: string | undefined;
  let activity = `${command.action.replaceAll('-', ' ')} saved`;
  const cents = (n: number) => Math.round(n * 100);
  const exists = async (table: string, key: string) => {
    if (
      !(await tx.execute({ sql: `SELECT id FROM ${ns}${table} WHERE id=?`, args: [key] })).rows
        .length
    )
      throw new HttpError(400, 'Record not found');
  };
  try {
    if (command.action === 'voucher' || command.action === 'expense') {
      await tx.execute({
        sql: `INSERT INTO ${ns}expense_types VALUES (?,?)`,
        args: [id, command.expense_type],
      });
    }
    switch (command.action) {
      case 'revise':
        activity = await revise(tx, ns, actor, command);
        break;
      case 'property':
        await tx.execute({
          sql: `INSERT INTO ${ns}properties VALUES (?,?,?,?,?)`,
          args: [id, command.name, command.address, 'USD', 1500],
        });
        break;
      case 'unit':
        if (!command.non_lettable && !command.rent)
          throw new HttpError(400, 'Enter the monthly rent for a lettable unit');
        if (command.non_lettable && command.rent)
          throw new HttpError(400, 'Non-lettable units cannot have rent');
        await exists('properties', command.property_id);
        if (
          (
            await tx.execute({
              sql: `SELECT id FROM ${ns}units WHERE property_id=? AND name=?`,
              args: [command.property_id, command.name],
            })
          ).rows.length
        )
          throw new HttpError(400, 'Unit name already exists');
        await tx.execute({
          sql: `INSERT INTO ${ns}units VALUES (?,?,?,?,?,?)`,
          args: [
            id,
            command.property_id,
            command.name,
            command.type,
            cents(command.rent ?? 0),
            command.non_lettable ? 'Non-lettable' : 'Available',
          ],
        });
        break;
      case 'tenant': {
        const unit = (
          await tx.execute({
            sql: `SELECT status FROM ${ns}units WHERE id=?`,
            args: [command.unit_id],
          })
        ).rows[0];
        if (!unit || unit.status !== 'Available')
          throw new HttpError(400, 'Choose an available unit');
        if (command.end <= command.start)
          throw new HttpError(400, 'Lease end must follow start date');
        await tx.execute({
          sql: `INSERT INTO ${ns}tenants VALUES (?,?,?,?,?,?,?)`,
          args: [
            id,
            command.name,
            command.email,
            command.phone,
            command.unit_id,
            command.start,
            command.end,
          ],
        });
        await tx.execute({
          sql: `UPDATE ${ns}units SET status='Occupied' WHERE id=?`,
          args: [command.unit_id],
        });
        break;
      }
      case 'mail-settings':
        if (!['admin', 'owner'].includes(actor.role))
          throw new HttpError(403, 'Administrator required');
        await tx.execute({
          sql: `INSERT OR REPLACE INTO ${ns}mail_settings VALUES(1,?,?,?,?,?,?)`,
          args: [
            Number(command.receipts),
            Number(command.scheduled),
            command.before_days,
            command.after_days,
            command.instructions,
            command.accent,
          ],
        });
        // Recheck today's advance window without resetting the original billing month.
        await tx.execute(
          `UPDATE ${ns}billing SET last_run=date('now','-1 day') WHERE enabled=1 AND last_run=date('now')`,
        );
        break;
      case 'discard-draft':
        await exists('drafts', command.id);
        await tx.execute({ sql: `DELETE FROM ${ns}drafts WHERE id=?`, args: [command.id] });
        break;
      case 'send-invoice': {
        const draft = await tx.execute({
          sql: `DELETE FROM ${ns}drafts WHERE id=? RETURNING *`,
          args: [command.id],
        });
        if (draft.rows.length) {
          const d = draft.rows[0];
          await tx.execute({
            sql: `INSERT INTO ${ns}invoices VALUES(?,?,?,?,?)`,
            args: [d.id, d.tenant_id, d.amount, d.due, d.description],
          });
        }
        delivery = await enqueue(tx, ns, command.id);
        break;
      }
      case 'send-receipt': {
        const payment = (
          await tx.execute({
            sql: `SELECT invoice_id FROM ${ns}payments WHERE id=? AND amount>0`,
            args: [command.id],
          })
        ).rows[0];
        if (!payment) throw new HttpError(404, 'Payment not found');
        delivery = await enqueue(tx, ns, String(payment.invoice_id), command.id);
        break;
      }
      case 'invoice':
        await exists('tenants', command.tenant_id);
        await tx.execute({
          sql: `INSERT INTO ${ns}${command.mode === 'draft' ? 'drafts' : 'invoices'} VALUES (?,?,?,?,?)`,
          args: [
            `INV-${id.slice(0, 8).toUpperCase()}`,
            command.tenant_id,
            cents(command.amount),
            command.due,
            command.description,
          ],
        });
        if (command.mode === 'send')
          delivery = await enqueue(tx, ns, `INV-${id.slice(0, 8).toUpperCase()}`);
        if (command.mode === 'draft') activity = 'Invoice draft saved';
        break;
      case 'lease': {
        if (!['owner', 'admin', 'editor'].includes(actor.role))
          throw new HttpError(403, 'Lease access required');
        const details = (
          await tx.execute({
            sql: `SELECT t.name tenant,t.start,t.end,u.name unit,u.rent,p.name property,p.address,p.currency
        FROM ${ns}tenants t JOIN ${ns}units u ON t.unit_id=u.id JOIN ${ns}properties p ON u.property_id=p.id WHERE t.id=?`,
            args: [command.tenant_id],
          })
        ).rows[0];
        if (!details) throw new HttpError(404, 'Tenant unavailable');
        await tx.execute({
          sql: `INSERT INTO ${ns}leases(id,tenant_id,terms,details,prepared_by) VALUES(?,?,?,?,?)`,
          args: [
            id,
            command.tenant_id,
            command.terms,
            JSON.stringify({ ...details, manager: actor.name, landlord: command.landlord }),
            actor.userName,
          ],
        });
        break;
      }
      case 'signed-lease': {
        if (!['owner', 'admin', 'editor'].includes(actor.role))
          throw new HttpError(403, 'Lease access required');
        const savedLease = (
          await tx.execute({
            sql: `SELECT terms FROM ${ns}leases WHERE id=?`,
            args: [command.lease_id],
          })
        ).rows[0];
        if (
          !savedLease ||
          (command.expected_terms !== undefined && command.expected_terms !== savedLease.terms)
        )
          throw new HttpError(
            409,
            'The agreement has changed. Review the saved version before uploading.',
          );
        const bytes = Buffer.from(command.file.split(',')[1], 'base64');
        const signature = bytes.subarray(0, 12).toString('hex');
        const mime = command.file.slice(5, command.file.indexOf(';'));
        if (
          !(
            (mime === 'application/pdf' && signature.startsWith('255044462d')) ||
            (mime === 'image/jpeg' && signature.startsWith('ffd8ff')) ||
            (mime === 'image/png' && signature.startsWith('89504e470d0a1a0a')) ||
            (mime === 'image/webp' &&
              signature.startsWith('52494646') &&
              signature.endsWith('57454250'))
          )
        )
          throw new HttpError(400, 'Invalid signed file');
        await tx.execute({
          sql: `INSERT INTO ${ns}signed_leases(id,lease_id,file,uploaded_by) VALUES(?,?,?,?)`,
          args: [id, command.lease_id, command.file, actor.userName],
        });
        break;
      }
      case 'payment':
      case 'cheque-status':
        delivery = await collect(tx, ns, id, actor, command);
        activity =
          command.action === 'payment'
            ? command.method + ' received by ' + actor.userName
            : 'Cheque ' + command.id + ' ' + command.next + ' by ' + actor.userName;
        break;
      case 'supplier': {
        await exists('properties', command.property_id);
        if (
          (
            await tx.execute({
              sql: `SELECT 1 FROM ${ns}suppliers WHERE property_id=? AND name=? AND id<>?`,
              args: [command.property_id, command.name, command.id || ''],
            })
          ).rows.length
        )
          throw new HttpError(409, 'Supplier already exists for this property');
        if (command.id) {
          const before = (
            await tx.execute({ sql: `SELECT * FROM ${ns}suppliers WHERE id=?`, args: [command.id] })
          ).rows[0];
          const saved = await tx.execute({
            sql: `UPDATE ${ns}suppliers SET name=?,category=?,email=?,phone=? WHERE id=? AND property_id=?`,
            args: [
              command.name,
              command.category,
              command.email,
              command.phone,
              command.id,
              command.property_id,
            ],
          });
          if (!saved.rowsAffected) throw new HttpError(404, 'Supplier not found');
          await audit(
            tx,
            ns,
            actor,
            'suppliers',
            command.id,
            before,
            {
              ...before,
              name: command.name,
              category: command.category,
              email: command.email,
              phone: command.phone,
            },
            '',
          );
        } else
          await tx.execute({
            sql: `INSERT INTO ${ns}suppliers(id,property_id,name,category,email,phone) VALUES(?,?,?,?,?,?)`,
            args: [
              id,
              command.property_id,
              command.name,
              command.category,
              command.email,
              command.phone,
            ],
          });
        activity = 'Supplier ' + command.name + ' saved by ' + actor.userName;
        break;
      }
      case 'supplier-status':
        if (!['owner', 'admin'].includes(actor.role))
          throw new HttpError(403, 'Administrator required');
        await exists('suppliers', command.id);
        await tx.execute({
          sql: `UPDATE ${ns}suppliers SET active=? WHERE id=?`,
          args: [Number(command.active), command.id],
        });
        break;
      case 'billing':
      case 'bill-now': {
        if (!['owner', 'admin'].includes(actor.role))
          throw new HttpError(403, 'Administrator required');
        await exists('properties', command.property_id);
        const today = new Date().toISOString().slice(0, 10);
        if (command.action === 'billing') {
          await tx.execute({
            sql: `INSERT INTO ${ns}billing(id,enabled,day,starts) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled,day=excluded.day,starts=excluded.starts,last_run=NULL`,
            args: [command.property_id, Number(command.enabled), command.day, today.slice(0, 7)],
          });
          activity =
            'Monthly billing ' + (command.enabled ? 'enabled' : 'paused') + ' by ' + actor.userName;
        }
        const count = await generateRent(tx, ns, today, command.property_id);
        activity += ' / ' + count + ' rent invoices created';
        break;
      }
      case 'review': {
        if (actor.role !== 'owner')
          throw new HttpError(403, 'Only the organization owner can review vouchers');
        const lastEdit = (
          await tx.execute({
            sql: `SELECT id FROM ${ns}revisions WHERE entity='vouchers' AND record_id=? ORDER BY rowid DESC LIMIT 1`,
            args: [command.id],
          })
        ).rows[0];
        if ((lastEdit?.id || '') !== command.revision_id)
          throw new HttpError(409, 'Voucher changed. Reload before reviewing it.');
        if (command.decision === 'Rejected' && !command.note)
          throw new HttpError(400, 'Give a reason for rejecting this voucher');
        const at = new Date().toISOString();
        const approving = command.decision === 'Approved';
        if (approving && command.signature !== actor.userName.trim())
          throw new HttpError(400, 'Sign with your account name to approve this voucher');
        const ink = command.ink || '[]';
        if (approving && command.ink) {
          try {
            const point = z.tuple([
              z.number().int().min(0).max(400),
              z.number().int().min(0).max(110),
            ]);
            z.array(z.array(point).min(2).max(2000)).max(80).parse(JSON.parse(ink));
          } catch {
            throw new HttpError(400, 'Invalid signature. Clear it and sign again.');
          }
        }
        // Preserve prior reviews. An unpaid legacy approval still needs the owner's signature.
        const review = await tx.execute({
          sql: `INSERT OR IGNORE INTO ${ns}reviews SELECT id,?,?,?,?,? FROM ${ns}vouchers WHERE id=? AND status='Pending'`,
          args: [command.decision, actor.userName, actor.userId, at, command.note, command.id],
        });
        if (approving) {
          const signed = await tx.execute({
            sql: `INSERT OR IGNORE INTO ${ns}voucher_signatures SELECT v.id,?,?,?,? FROM ${ns}vouchers v
              JOIN ${ns}reviews r ON r.id=v.id WHERE v.id=? AND v.status='Pending' AND r.decision='Approved'`,
            args: [actor.userId, actor.userName, at, ink, command.id],
          });
          if (!signed.rowsAffected)
            throw new HttpError(409, 'Voucher is unavailable or already signed');
        } else if (!review.rowsAffected)
          throw new HttpError(409, 'Voucher is unavailable or already reviewed');
        if (command.decision === 'Rejected')
          await tx.execute({
            sql: `UPDATE ${ns}vouchers SET status='Cancelled',closed_by=?,closed_id=?,closed_at=? WHERE id=?`,
            args: [actor.userName, actor.userId, new Date().toISOString(), command.id],
          });
        activity = command.id + ' ' + command.decision + ' by ' + actor.userName;
        break;
      }
      case 'voucher':
        await exists('properties', command.property_id);
        await tx.execute({
          sql: `INSERT INTO ${ns}vouchers(id,property_id,payee,category,description,amount,date,prepared_by,prepared_id) VALUES(?,?,?,?,?,?,?,?,?)`,
          args: [
            id,
            command.property_id,
            command.payee,
            command.category,
            command.description,
            cents(command.amount),
            command.date,
            actor.userName,
            actor.userId,
          ],
        });
        if (command.supplier_id) {
          const linked = await tx.execute({
            sql: `INSERT INTO ${ns}voucher_suppliers SELECT ?,id FROM ${ns}suppliers WHERE property_id=? AND active=1 AND id=? AND name=?`,
            args: [id, command.property_id, command.supplier_id, command.payee],
          });
          if (!linked.rowsAffected)
            throw new HttpError(400, 'Choose an active supplier for this property');
        }
        activity = id + ' prepared by ' + actor.userName;
        break;
      case 'settle':
      case 'cancel-voucher': {
        if (!['owner', 'admin'].includes(actor.role))
          throw new HttpError(403, 'Only owners and admins can close vouchers');
        const v = (
          await tx.execute({ sql: `SELECT * FROM ${ns}vouchers WHERE id=?`, args: [command.id] })
        ).rows[0];
        if (!v) throw new HttpError(404, 'Voucher not found');
        if (v.status !== 'Pending') throw new HttpError(409, 'Voucher already closed');
        const payment = command.action === 'settle' ? command : null;
        if (payment) {
          if (
            !(
              await tx.execute({
                sql: `SELECT 1 FROM ${ns}voucher_signatures WHERE id=?`,
                args: [v.id],
              })
            ).rows.length
          )
            throw new HttpError(409, 'Approve the voucher before recording a payment');
          if (payment.date < String(v.date))
            throw new HttpError(400, 'Payment predates the voucher');
          if (
            (
              await tx.execute({
                sql: `SELECT 1 FROM ${ns}vouchers WHERE property_id=? AND method=? AND reference=?`,
                args: [v.property_id, payment.method, payment.reference],
              })
            ).rows.length
          )
            throw new HttpError(409, 'Payment reference already used for this property and method');
          await tx.execute({
            sql: `INSERT INTO ${ns}expenses VALUES(?,?,?,?,?,?)`,
            args: [id, v.property_id, v.category, v.description, v.amount, payment.date],
          });
          await tx.execute({
            sql: `INSERT INTO ${ns}expense_types SELECT ?,expense_type FROM ${ns}expense_types WHERE id=?`,
            args: [id, v.id],
          });
        }
        const status = payment ? 'Paid' : 'Cancelled';
        const updated = await tx.execute({
          sql: `UPDATE ${ns}vouchers SET status=?,expense_id=?,method=?,reference=?,paid_on=?,closed_by=?,closed_id=?,closed_at=? WHERE id=? AND status='Pending'`,
          args: [
            status,
            payment ? id : null,
            payment?.method ?? null,
            payment?.reference ?? null,
            payment?.date ?? null,
            actor.userName,
            actor.userId,
            new Date().toISOString(),
            v.id,
          ],
        });
        if (!updated.rowsAffected) throw new HttpError(409, 'Voucher already closed');
        activity = v.id + ' marked ' + status + ' by ' + actor.userName;
        break;
      }
      case 'expense':
        await exists('properties', command.property_id);
        await tx.execute({
          sql: `INSERT INTO ${ns}expenses VALUES (?,?,?,?,?,?)`,
          args: [
            id,
            command.property_id,
            command.category,
            command.description,
            cents(command.amount),
            command.date,
          ],
        });
        break;
      case 'maintenance':
        await exists('units', command.unit_id);
        await tx.execute({
          sql: `INSERT INTO ${ns}maintenance VALUES (?,?,?,?,?,?)`,
          args: [
            id,
            command.unit_id,
            command.title,
            command.priority,
            'Open',
            new Date().toISOString().slice(0, 10),
          ],
        });
        break;
      case 'resolve':
        await exists('maintenance', command.id);
        await tx.execute({
          sql: `UPDATE ${ns}maintenance SET status=? WHERE id=?`,
          args: [command.status, command.id],
        });
        break;
      case 'lead':
        await tx.execute({
          sql: `INSERT INTO ${ns}leads VALUES (?,?,?,?,?)`,
          args: [id, command.name, command.email, command.interest, 'New'],
        });
        break;
      case 'lead-status':
        await exists('leads', command.id);
        await tx.execute({
          sql: `UPDATE ${ns}leads SET status=? WHERE id=?`,
          args: [command.status, command.id],
        });
        break;
      case 'fee': {
        const property = (
          await tx.execute({
            sql: `SELECT * FROM ${ns}properties WHERE id=?`,
            args: [command.property_id],
          })
        ).rows[0];
        if (!property) throw new HttpError(400, 'Record not found');
        await audit(
          tx,
          ns,
          actor,
          'properties',
          command.property_id,
          property,
          { ...property, fee: cents(command.fee) },
          'Management fee',
        );
        await tx.execute({
          sql: `UPDATE ${ns}properties SET fee=? WHERE id=?`,
          args: [cents(command.fee), command.property_id],
        });
        break;
      }
    }
    await tx.execute({
      sql: `INSERT INTO ${ns}activity VALUES (?,?,?)`,
      args: [randomUUID(), activity, new Date().toISOString()],
    });
    await tx.commit();
  } catch (e) {
    await tx.rollback();
    throw e;
  } finally {
    tx.close();
  }
  // The financial transaction is final even if the provider is unavailable.
  const mail = delivery
    ? await deliver(db, ns, actor.name, delivery).catch(() => 'Pending')
    : undefined;
  return { id, mail: delivery ? mail || 'Pending' : undefined };
}

// A monthly lease has one rent invoice per due month. Respect existing manual invoices.
async function generateRent(tx: Transaction, ns: string, today: string, propertyId: string) {
  const rule = (
    await tx.execute({
      sql: `SELECT * FROM ${ns}billing WHERE id=? AND enabled=1`,
      args: [propertyId],
    })
  ).rows[0];
  if (!rule) return 0;
  const previous = String(rule.last_run || '').slice(0, 7);
  const start = previous > String(rule.starts) ? previous : String(rule.starts);
  const day = String(rule.day).padStart(2, '0');
  // Create rent in time for an advance reminder, including across month boundaries.
  const lead = (await tx.execute(`SELECT before_days FROM ${ns}mail_settings WHERE id=1`)).rows[0];
  const through = new Date(Date.parse(today) + Number(lead?.before_days || 0) * 86400000)
    .toISOString()
    .slice(0, 10);
  const created = await tx.execute({
    sql: `WITH RECURSIVE dates(due) AS (
    SELECT ? UNION ALL SELECT date(due,'+1 month') FROM dates WHERE date(due,'+1 month')<=?
 ) INSERT INTO ${ns}invoices(id,tenant_id,amount,due,description)
 SELECT 'RENT-'||hex(randomblob(8)),t.id,u.rent,d.due,'Monthly rent / '||substr(d.due,1,7)
 FROM ${ns}tenants t JOIN ${ns}units u ON t.unit_id=u.id CROSS JOIN dates d
 WHERE u.property_id=? AND u.rent>0 AND u.status='Occupied' AND d.due<=? AND d.due BETWEEN t.start AND t.end
 AND NOT EXISTS(SELECT 1 FROM ${ns}invoices i WHERE i.tenant_id=t.id AND substr(i.due,1,7)=substr(d.due,1,7))
 RETURNING id,tenant_id,substr(due,1,7) AS period`,
    args: [start + '-' + day, through, propertyId, through],
  });
  if (created.rows.length) {
    await tx.execute({
      sql: `INSERT INTO ${ns}rent_runs SELECT id,tenant_id,substr(due,1,7) FROM ${ns}invoices WHERE id LIKE 'RENT-%' AND id NOT IN (SELECT id FROM ${ns}rent_runs)`,
      args: [],
    });
  }
  await tx.execute({
    sql: `UPDATE ${ns}billing SET last_run=? WHERE id=?`,
    args: [today, propertyId],
  });
  return created.rows.length;
}

export async function scheduledBilling() {
  const auth = await identity();
  const today = new Date().toISOString().slice(0, 10);
  const orgs = (await auth.execute('SELECT name,database_file FROM organizations')).rows;
  let failed = 0;
  for (const org of orgs) {
    try {
      await inOrganization(String(org.database_file), async () => {
        const db = client(),
          ns = prefix();
        // Skip unopened workspaces. The scheduler must never seed demo records.
        if (
          !(
            await db.execute({
              sql: "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",
              args: [ns + 'billing'],
            })
          ).rows.length
        )
          return;
        await database();
        const rules = await db.execute({
          sql: `SELECT id FROM ${ns}billing WHERE enabled=1 AND (last_run IS NULL OR last_run<?)`,
          args: [today],
        });
        for (const row of rules.rows) {
          const tx = await db.transaction('write');
          try {
            const count = await generateRent(tx, ns, today, String(row.id));
            if (count)
              await tx.execute({
                sql: `INSERT INTO ${ns}activity VALUES(?,?,?)`,
                args: [
                  randomUUID(),
                  count + ' scheduled rent invoices created',
                  new Date().toISOString(),
                ],
              });
            await tx.commit();
          } finally {
            tx.close();
          }
        }
        await runMail(db, ns, String(org.name));
      });
    } catch {
      failed++;
      console.error('Monthly billing failed for workspace', org.database_file);
    }
  }
  if (failed) throw new Error('Billing failed in ' + failed + ' workspaces');
}
