'use client';

import { useRef, useEffect, useState, type FormEvent, type ReactNode } from 'react';

import './section-downloads.css';
import type { Format, Sheet } from './report-download';
import RevisionDialog, { type Revision } from './revision-dialog';
import { allowed, financial, type Entity } from '../lib/revision-fields';
import Link from 'next/link';
import Shamim from './shamim';
import { leaseRegister } from '../lib/lease-register';
import LeaseAgreements from './lease-agreements';
import { CollectionForm, CollectionHistory } from './collection-form';
import { flushSync } from 'react-dom';
import { ExpenseOptions, SignVoucher, VoucherSignature } from './voucher';
import { EmailSettings, Delivery, SenderWarning } from './tenant-email';
import { useAccount, OrganizationSettings } from './account-shell';
import { range, shift } from './period';
import { LanaiLogo, WorkspaceSkeleton } from './brand';
import './portfolio.css';
import './interior.css';
import { City, WorkspaceTools, UnitMap, Setup, LedgerHighlights } from './workspace-tools';
import { Fragment } from 'react';
import {
  Banknote,
  DoorOpen,
  Landmark,
  PanelLeftClose,
  PanelLeftOpen,
  CalendarDays,
} from 'lucide-react';
import { CashTrend, Portfolio } from './executive';
import BillingPanel from './billing-panel';
import { CalendarClock, Truck } from 'lucide-react';
import OwnerReport from './owner-report';

import { usePathname } from 'next/navigation';

import {
  LayoutDashboard,
  Building2,
  Users,
  Receipt,
  ArrowUpRight,
  ChartNoAxesCombined,
  Wrench,
  Contact,
  Settings,
  Plus,
  Download,
  X,
  Search,
  Check,
  ArrowDownLeft,
  FileText,
  Wallet,
  LoaderCircle,
  Menu,
} from 'lucide-react';

type Row = { id: string; [key: string]: string | number };
type Data = Record<string, Row[]>;

const nav = [
  ['overview', 'Overview', LayoutDashboard],
  ['properties', 'Properties', Building2],
  ['tenants', 'Tenants & leases', Users],
  ['leases', 'Lease agreements', FileText],
  ['invoices', 'Invoices', Receipt],
  ['billing', 'Rent billing', CalendarClock],
  ['payments', 'Payments', Wallet],
  ['suppliers', 'Suppliers', Truck],
  ['vouchers', 'Payment vouchers', FileText],
  ['expenses', 'Expenses', ArrowUpRight],
  ['maintenance', 'Maintenance', Wrench],
  ['crm', 'Leads & viewings', Contact],
  ['reports', 'Reports', ChartNoAxesCombined],
  ['settings', 'Settings', Settings],
] as const;

const money = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n / 100);

const today = () => new Date().toISOString().slice(0, 10);

const labels: Record<string, string> = {
  property: 'Add property',
  unit: 'Add unit',
  tenant: 'Add tenant & lease',
  invoice: 'Create invoice',
  payment: 'Record payment',
  supplier: 'Add supplier',
  voucher: 'New voucher',
  review: 'Sign payment voucher',
  settle: 'Record voucher payment',
  expense: 'Record expense',
  maintenance: 'New maintenance request',
  lead: 'Add lead',
  fee: 'Management fee',
};

export default function Workspace() {
  const account = useAccount();
  const initials = account.user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();
  const role = account.organization.role;
  const leaseAccess = ['owner', 'admin', 'editor'].includes(role);
  const writable = !['viewer', 'landlord'].includes(role);
  const canWrite = (action: string) =>
    writable &&
    (role === 'caretaker'
      ? ['payment', 'maintenance', 'resolve'].includes(action)
      : role === 'accountant'
        ? ['payment', 'invoice', 'voucher', 'expense', 'supplier'].includes(action)
        : true);
  const owner = account.organization.role === 'owner';
  const admin = ['owner', 'admin'].includes(account.organization.role);
  const pathname = usePathname();
  const section = pathname.split('/')[1] || 'overview';
  const [revision, setRevision] = useState<Revision | null>(null);
  function edit(entity: Entity, row: Row) {
    if (!allowed(role, entity)) return null;
    const launch = (reverse: boolean, switchLetting = false) => {
      setError('');
      setDetail(null);
      setRevision({ entity, row, reverse, switchLetting });
    };
    return (
      <span className="pv-actions">
        {!(entity === 'payments' && row.method === 'Cheque') && (
          <button className="text-button" onClick={() => launch(false)}>
            {financial(entity) ? 'Correct' : entity === 'properties' ? 'Edit property' : 'Edit'}
          </button>
        )}
        {entity === 'units' && ['Available', 'Non-lettable'].includes(String(row.status)) && (
          <button className="text-button" onClick={() => launch(false, true)}>
            {row.status === 'Available' ? 'Make non-lettable' : 'Make lettable'}
          </button>
        )}
        {financial(entity) && (
          <button className="text-button" onClick={() => launch(true)}>
            Reverse
          </button>
        )}
      </span>
    );
  }
  const generation = useRef(0),
    updated = useRef(Date.now());
  const [data, setData] = useState<Data | null>(account.initialRecords),
    [error, setError] = useState(''),
    [property, setProperty] = useState(''),
    [anchor, setMonth] = useState(today().slice(0, 7)),
    [preset, setPreset] = useState('1'),
    [custom, setCustom] = useState(today().slice(0, 7)),
    [exporting, setExporting] = useState(false),
    [query, setQuery] = useState(''),
    [modal, setModal] = useState(''),
    [supplier, setSupplier] = useState<Row | null>(null),
    [historyId, setHistoryId] = useState(''),
    [signing, setSigning] = useState<Row | null>(null),
    [settling, setSettling] = useState<Row | null>(null),
    [voucherFilter, setVoucherFilter] = useState('All'),
    [detail, setDetail] = useState<Row | null>(null),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [compact, setCompact] = useState(false),
    [mobile, setMobile] = useState(false);

  const selectionKey = 'reos-selection:' + account.user.id + ':' + account.organization.id;
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(selectionKey) || 'null');
      if (!saved) return;
      const valid = (m: string) =>
        /^(19[0-9]{2}|20[0-9]{2}|21[0-9]{2}|2200)-(0[1-9]|1[0-2])$/.test(m);
      if (
        valid(saved.anchor) &&
        valid(saved.custom) &&
        ['1', '2', '3', '6', '12', 'quarter', 'year', 'ytd', 'custom'].includes(saved.preset)
      ) {
        setMonth(saved.anchor);
        setCustom(saved.custom);
        setPreset(saved.preset);
        setProperty(saved.property);
      }
    } catch {
      /* Storage may be disabled. */
    }
  }, [selectionKey]);
  useEffect(() => {
    if (data)
      sessionStorage.setItem(selectionKey, JSON.stringify({ anchor, custom, preset, property }));
  }, [data, anchor, custom, preset, property, selectionKey]);
  async function load() {
    const request = ++generation.current;
    try {
      const r = await fetch('/api/workspace', {
        cache: 'no-store',
        headers: { 'x-organization-id': account.organization.id },
      });
      const d = await r.json();
      if (request !== generation.current) return;
      if (!r.ok) {
        if (r.status === 401 || r.status === 403) {
          location.reload();
          return;
        }
        throw Error(d.error);
      }
      updated.current = Date.now();
      setData(d);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load workspace');
    }
  }
  useEffect(() => {
    if (!account.initialRecords) load();
    const refresh = () => {
      if (document.visibilityState === 'visible' && Date.now() - updated.current >= 60000) load();
    };
    window.addEventListener('focus', refresh);
    const interval = setInterval(refresh, 60000);
    return () => {
      generation.current++;
      window.removeEventListener('focus', refresh);
      clearInterval(interval);
    };
  }, []);
  useEffect(() => {
    setModal('');
    setRevision(null);
    setDetail(null);
    setError('');
    setHistoryId('');
    setSupplier(null);
    setVoucherFilter('All');
    setQuery('');
    setMobile(false);
  }, [section]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(''), 4000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMobile(false);
        setModal('');
        setRevision(null);
        setDetail(null);
      }
    }
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);

  useEffect(() => {
    if (!modal && !detail && !revision) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const items = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>('button,input:not([type="hidden"]),select,a[href]') ||
          [],
      ).filter((el) => !el.hasAttribute('disabled'));
    items()[0]?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const all = items(),
        first = all[0],
        last = all[all.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', trap);
    return () => {
      document.removeEventListener('keydown', trap);
      previous?.focus();
    };
  }, [modal, detail, revision]);
  async function command(payload: Record<string, unknown>) {
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/workspace', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': account.organization.id,
        },
        body: JSON.stringify(payload),
      });
      const result = await r.json();
      if (!r.ok) {
        if (r.status === 401 || r.status === 403) {
          location.reload();
          return false;
        }
        throw Error(result.error);
      }
      await load();
      setModal('');
      setRevision(null);
      setNotice(
        payload.method === 'Cheque'
          ? 'Cheque received. Awaiting deposit.'
          : result.mail === 'Failed'
            ? 'Saved. Email failed. Open the delivery history for details.'
            : result.mail === 'Sent'
              ? 'Saved. Email submitted for delivery.'
              : result.mail === 'Pending'
                ? 'Saved. Email pending.'
                : payload.mode === 'draft'
                  ? 'Draft saved without sending'
                  : 'Saved to your workspace',
      );
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const mode = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') || 'draft';
    if (modal === 'payment') {
      await command({
        ...f,
        action: 'payment',
        documents: JSON.parse(String(f.documents)),
        cheque: f.cheque ? JSON.parse(String(f.cheque)) : undefined,
      });
      return;
    }
    await command({
      action: modal,
      ...f,
      ...(modal === 'invoice' ? { mode } : {}),
      ...(modal === 'review' ? { revision_id: signing?.revision_id || '' } : {}),
    });
  }

  if (!data)
    return error ? (
      <div className="loading">
        <LanaiLogo />
        <p role="alert">{error}</p>
        <button className="button" onClick={load}>
          Try again
        </button>
      </div>
    ) : (
      <WorkspaceSkeleton />
    );
  const current = data.properties.find((p) => p.id === property) ||
    data.properties[0] || { id: '', name: 'No properties yet', address: '', fee: 1500 };
  const units = data.units.filter((u) => u.property_id === current.id);
  const tenants = data.tenants.filter((t) => units.some((u) => u.id === t.unit_id));
  const drafts = data.drafts.filter((i) => tenants.some((t) => t.id === i.tenant_id));
  const invoices = data.invoices.filter((i) => tenants.some((t) => t.id === i.tenant_id));
  const payments = data.payments.filter((p) => invoices.some((i) => i.id === p.invoice_id));
  const { start, end: month, period, includes } = range(anchor, preset, custom);
  const periodPayments = payments.filter((p) => includes(p.date));
  const suppliers = data.suppliers.filter((r) => r.property_id === current.id);
  const categories = [...data.expenses, ...data.vouchers, ...suppliers]
    .filter((r) => r.property_id === current.id)
    .map((r) => String(r.category));
  const vouchers: Row[] = data.vouchers
    .filter((v) => v.property_id === current.id)
    .map((v) => {
      const review = data.reviews.find((r) => r.id === v.id);
      const supplierId = data.voucher_suppliers.find((r) => r.id === v.id)?.supplier_id;
      return {
        ...v,
        supplier_id: supplierId || '',
        decision: review?.decision || '',
        reviewer: review?.reviewer || '',
        reviewed_at: review?.reviewed_at || '',
        note: review?.note || '',
        signer: review?.signer || '',
        signed_at: review?.signed_at || '',
        ink: review?.ink || '',
        status:
          v.status === 'Pending' && review?.signer
            ? 'Approved'
            : review?.decision === 'Rejected'
              ? 'Rejected'
              : v.status,
      };
    });
  const approved = vouchers.filter((v) => v.status === 'Approved');
  const register = vouchers
    .filter((v) => includes(v.paid_on || v.date))
    .sort((a, b) => String(b.paid_on || b.date).localeCompare(String(a.paid_on || a.date)));
  const pending = vouchers.filter((v) => v.status === 'Pending');
  const voucherFor = new Map(vouchers.filter((v) => v.expense_id).map((v) => [v.expense_id, v]));
  const costs = data.expenses
    .filter((e) => e.property_id === current.id && includes(e.date))
    .map((e) => {
      const v = voucherFor.get(e.id);
      return {
        ...e,
        voucher: v?.id || '',
        payee: v?.payee || '',
        method: v?.method || '',
        reference: v?.reference || '',
      } as Row;
    });
  function printVoucher(v: Row) {
    flushSync(() => setDetail({ ...v, kind: 'Voucher' }));
    window.print();
  }
  async function voucherFile(v: Row) {
    try {
      const { voucherPdf } = await import('./report-download');
      await voucherPdf(account.organization.name, String(current.name), v);
    } catch {
      setError('Voucher download failed. Please try again.');
    }
  }
  const total = (rows: Row[]) => rows.reduce((s, r) => s + Number(r.amount), 0);
  const income = total(periodPayments),
    expenses = total(costs),
    fee = Math.round((income * Number(current.fee)) / 10000),
    net = income - expenses - fee;
  const paid = (i: Row) => total(data.payments.filter((p) => p.invoice_id === i.id)),
    balance = (i: Row) => Number(i.amount) - paid(i);
  const open = invoices.filter((i) => balance(i) > 0);
  const occupied = units.filter((u) => u.status === 'Occupied').length;
  const lettable = units.filter((u) => u.status !== 'Non-lettable').length;
  const occupancy = lettable ? Math.round((occupied / lettable) * 1000) / 10 : 0;
  const find = (table: string, id: unknown, field = 'name') =>
    String(data[table].find((r) => r.id === id)?.[field] || '—');
  const matching = (rows: Row[]) =>
    rows.filter((r) => Object.values(r).join(' ').toLowerCase().includes(query.toLowerCase()));

  const title: Record<string, [string, string]> = {
    overview: [
      'A clearer view of your portfolio.',
      'Your properties, people and performance. All in one place.',
    ],
    properties: [
      'Spaces with a bigger picture.',
      'Manage your properties and the units within them.',
    ],
    leases: ['Lease agreements', 'Track expiry dates, prepare agreements and file signed copies.'],
    tenants: [
      'Good relationships start here.',
      'Residents, lease dates and contact details, together.',
    ],
    invoices: [
      'Every payment, accounted for.',
      'Issue rent invoices and follow outstanding balances.',
    ],
    payments: [
      'A clear trail of every receipt.',
      'Record payments and keep your balances in step.',
    ],
    suppliers: [
      'Supplier directory',
      'Manage service providers and review their outstanding and paid vouchers.',
    ],
    billing: ['Rent billing', 'Schedule monthly rent and follow up on unpaid balances.'],
    vouchers: [
      'Payment vouchers',
      'Only the organization owner can sign and approve vouchers. Paid vouchers count as expenses.',
    ],
    expenses: [
      'Know where every dollar goes.',
      'Track the costs of keeping your property running.',
    ],
    maintenance: ['Keep every space at its best.', 'From a new request to a job well done.'],
    crm: ['Your next residents start here.', 'Move enquiries from first contact to a viewing.'],
    reports: ['Owner statements & schedules.', 'A property statement ready to review and share.'],
    settings: ['Make this workspace yours.', 'Manage property fees and review team access.'],
  };

  const action: Record<string, string> = {
    properties: 'property',
    tenants: 'tenant',
    invoices: 'invoice',
    payments: 'payment',
    suppliers: 'supplier',
    vouchers: 'voucher',
    expenses: 'expense',
    maintenance: 'maintenance',
    crm: 'lead',
    settings: 'fee',
  };

  const jobs = data.maintenance.filter((j) => units.some((u) => u.id === j.unit_id));
  const activeJobs = jobs.filter((j) => j.status !== 'Resolved');
  const upcoming = tenants.filter(
    (t) =>
      String(t.end) >= today() &&
      String(t.end) <= new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
  );
  const overdue = open.filter((i) => String(i.due) < today());
  const months: (string | number)[][] = [];
  let cumulative = 0,
    fees = 0;
  for (let m = start; m <= month; m = shift(m, 1)) {
    const receipts = total(periodPayments.filter((r) => String(r.date).startsWith(m)));
    const out = total(costs.filter((r) => String(r.date).startsWith(m)));
    cumulative += receipts;
    const charge = Math.round((cumulative * Number(current.fee)) / 10000) - fees;
    fees += charge;
    months.push([m, receipts / 100, out / 100, charge / 100, (receipts - out - charge) / 100]);
  }
  const shownUnits = matching(
    units.map((u) => ({
      ...u,
      tenant:
        u.status === 'Non-lettable'
          ? '—'
          : tenants.find((t) => t.unit_id === u.id)?.name || 'Vacant',
    })),
  );
  const shownInvoices = matching(
    [...drafts, ...invoices].map((i) => ({
      ...i,
      draft: drafts.includes(i) ? 1 : 0,
      tenant: find('tenants', i.tenant_id),
    })),
  );
  const shownVouchers = matching(
    voucherFilter === 'Approved'
      ? approved
      : voucherFilter === 'Pending'
        ? pending
        : register.filter((v) => voucherFilter === 'All' || v.status === voucherFilter),
  );
  function historySheet(): Sheet {
    return {
      name: 'Edit history',
      headers: [
        'Time (UTC)',
        'User',
        'Action',
        'Section',
        'Record',
        'Previous USD',
        'New USD',
        'Reason',
      ],
      amounts: [5, 6],
      rows: (data!.revisions || []).map((a) => [
        a.created,
        a.actor,
        a.operation,
        a.entity,
        a.record_id,
        a.previous_amount == null ? '' : Number(a.previous_amount) / 100,
        a.new_amount == null ? '' : Number(a.new_amount) / 100,
        a.reason,
      ]),
    };
  }
  function sheetsFor(scope: string, records: Row[]): Sheet[] {
    const sheet = (
      name: string,
      headers: string[],
      rows: (string | number)[][],
      amounts: number[] = [],
      total = false,
    ): Sheet => ({ name, headers, rows, amounts, total });
    const usd = (n: unknown) => Number(n) / 100;
    const receipts = () =>
      sheet(
        'Payments',
        ['Date', 'Reference', 'Tenant', 'Invoice', 'Method', 'Receipt', 'Amount'],
        matching(periodPayments).map((p) => [
          p.date,
          p.reference,
          find('tenants', invoices.find((i) => i.id === p.invoice_id)?.tenant_id),
          p.invoice_id,
          p.method,
          data!.collections.find((c) => c.id === p.id)?.receipt || '',
          usd(p.amount),
        ]),
        [6],
        true,
      );
    const spending = () =>
      sheet(
        'Expenses',
        [
          'Date',
          'Category',
          'Type',
          'Description',
          'Voucher',
          'Payee',
          'Method',
          'Reference',
          'Amount',
        ],
        matching(costs).map((e) => [
          e.date,
          e.category,
          e.expense_type || '',
          e.description,
          e.voucher,
          e.payee,
          e.method,
          e.reference,
          usd(e.amount),
        ]),
        [8],
        true,
      );
    switch (scope) {
      case 'overview':
        return [
          sheet(
            'Overview',
            ['Month', 'Receipts', 'Expenses', 'Fee', 'Owner income'],
            months,
            [1, 2, 3, 4],
            true,
          ),
        ];
      case 'reports':
        return [
          sheet(
            'Owner statement',
            ['Description', 'Amount', 'Period'],
            [
              ['Rent received', usd(income), period],
              ['Operating expenses', -usd(expenses), period],
              ['Management fee', -usd(fee), period],
              ['Net owner income', usd(net), period],
            ],
            [1],
          ),
          spending(),
          receipts(),
        ];
      case 'collections':
        return [
          sheet(
            'Receipt book and cheques',
            [
              'Receipt',
              'Invoice',
              'Method',
              'Reference',
              'Received',
              'Amount',
              'Status',
              'Deposited',
              'Resolved',
            ],
            records.map((r) => [
              r.receipt || '',
              r.invoice_id,
              r.method,
              r.reference,
              r.received,
              usd(r.amount),
              r.status,
              r.deposited || '',
              r.resolved || '',
            ]),
            [5],
          ),
        ];
      case 'payments':
        return [receipts()];
      case 'expenses':
        return [spending()];
      case 'voucher':
      case 'supplierHistory':
      case 'vouchers': {
        const rows =
          scope === 'voucher'
            ? records
            : scope === 'supplierHistory'
              ? vouchers.filter((v) => v.supplier_id === historyId)
              : shownVouchers;
        return [
          sheet(
            scope === 'voucher' ? 'Payment voucher' : 'Payment vouchers',
            [
              'Voucher',
              'Issued',
              'Payee',
              'Category',
              'Type',
              'Purpose',
              'Amount',
              'Status',
              'Paid on',
              'Method',
              'Reference',
              'Signed by',
            ],
            rows.map((v) => [
              v.id,
              v.date,
              v.payee,
              v.category,
              v.expense_type || '',
              v.description,
              usd(v.amount),
              v.status,
              v.paid_on || '',
              v.method || '',
              v.reference || '',
              v.signer || '',
            ]),
            [6],
          ),
        ];
      }
      case 'properties':
        return [
          sheet(
            'Properties',
            ['Property', 'Address', 'Units', 'Management fee (%)'],
            data!.properties.map((p) => [
              p.name,
              p.address,
              data!.units.filter((u) => u.property_id === p.id).length,
              usd(p.fee),
            ]),
          ),
        ];
      case 'units':
        return [
          sheet(
            'Units',
            ['Unit', 'Tenant', 'Type', 'Monthly rent', 'Status'],
            shownUnits.map((u) => [u.name, u.tenant, u.type, usd(u.rent), u.status]),
            [3],
          ),
        ];
      case 'tenants':
        return [
          sheet(
            'Tenants',
            ['Tenant', 'Email', 'Phone', 'Unit', 'Lease start', 'Lease end'],
            matching(tenants).map((t) => [
              t.name,
              t.email,
              t.phone,
              find('units', t.unit_id),
              t.start,
              t.end,
            ]),
          ),
        ];
      case 'invoice':
      case 'invoices':
        return [
          sheet(
            'Invoices',
            ['Invoice', 'Tenant', 'Description', 'Due', 'Amount', 'Balance', 'Status'],
            (scope === 'invoice' ? records : shownInvoices).map((i) => [
              i.id,
              i.tenant,
              i.description,
              i.due,
              usd(i.amount),
              i.draft ? '' : usd(balance(i)),
              i.draft ? 'Draft' : !balance(i) ? 'Paid' : paid(i) ? 'Part paid' : 'Outstanding',
            ]),
            [4, 5],
          ),
        ];
      case 'maintenance':
        return [
          sheet(
            'Maintenance',
            ['Request', 'Unit', 'Priority', 'Status', 'Date'],
            matching(jobs).map((m) => [
              m.title,
              find('units', m.unit_id),
              m.priority,
              m.status,
              m.date,
            ]),
          ),
        ];
      case 'crm':
        return [
          sheet(
            'Leads',
            ['Name', 'Email', 'Interest', 'Stage'],
            matching(data!.leads).map((l) => [l.name, l.email, l.interest, l.status]),
          ),
        ];
      case 'suppliers':
        return [
          sheet(
            'Suppliers',
            ['Supplier', 'Category', 'Phone', 'Email', 'Status', 'Outstanding', 'Paid in period'],
            matching(suppliers).map((s) => {
              const linked = vouchers.filter((v) => v.supplier_id === s.id);
              return [
                s.name,
                s.category,
                s.phone,
                s.email,
                s.active ? 'Active' : 'Archived',
                usd(
                  total(linked.filter((v) => ['Pending', 'Approved'].includes(String(v.status)))),
                ),
                usd(total(linked.filter((v) => v.status === 'Paid' && includes(v.paid_on)))),
              ];
            }),
            [5, 6],
          ),
        ];
      case 'register':
        return [
          sheet(
            'Lease register',
            [
              'Tenant',
              'Unit',
              'Start',
              'End',
              'Monthly rent',
              'Document status',
              'Latest agreement',
            ],
            records.map((t) => [t.name, t.unit, t.start, t.end, usd(t.rent), t.stage, t.agreement]),
            [4],
          ),
        ];
      case 'leases':
        return [
          sheet(
            'Lease agreements',
            ['Agreement', 'Tenant', 'Prepared by', 'Created', 'Signature status'],
            records.map((l) => [
              l.id,
              find('tenants', l.tenant_id),
              l.prepared_by,
              l.created,
              data!.signed_leases.some((c) => c.lease_id === l.id)
                ? 'Signed copy on file'
                : 'Awaiting signature',
            ]),
          ),
        ];
      case 'billing':
        return [
          sheet(
            'Payment reminders',
            ['Invoice', 'Tenant', 'Due', 'Balance'],
            reminders.map((i) => [i.id, find('tenants', i.tenant_id), i.due, usd(balance(i))]),
            [3],
            true,
          ),
        ];
      case 'history':
        return [historySheet()];
      case 'settings':
        return [
          sheet(
            'Recent workspace activity',
            ['Action', 'Time'],
            [...data!.activity]
              .reverse()
              .slice(0, 15)
              .map((a) => [a.message, a.date]),
          ),
        ];
      default:
        throw Error('Unknown section');
    }
  }
  const reminders = open
    .filter((i) => String(i.due) <= new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10))
    .sort((a, b) => String(a.due).localeCompare(String(b.due)));
  async function download(kind: Format, scope = section, records: Row[] = []) {
    setExporting(true);
    try {
      const { download } = await import('./report-download');
      const dated = [
        'payments',
        'overview',
        'reports',
        'expenses',
        'suppliers',
        'vouchers',
      ].includes(scope);
      const allDates = scope === 'vouchers' && ['Pending', 'Approved'].includes(voucherFilter);
      await download(
        {
          organization: account.organization.name,
          property: ['properties', 'crm', 'settings', 'history'].includes(scope)
            ? 'Organization'
            : String(current.name),
          period:
            scope === 'history'
              ? 'Latest 100 changes'
              : allDates
                ? voucherFilter + ' - all dates'
                : dated
                  ? period
                  : ['invoice', 'voucher'].includes(scope)
                    ? records[0].id
                    : 'All dates',
          sheets: sheetsFor(scope, records),
        },
        kind,
      );
    } catch {
      setError('Download failed. Please try again.');
    } finally {
      setExporting(false);
    }
  }
  function exportsFor(scope: string, records: Row[] = []) {
    const single = ['voucher', 'invoice'].includes(scope);
    return (
      <span className="section-downloads" role="group" aria-label={'Download ' + scope}>
        {!single && <Download size={14} />}
        {(['csv', 'xlsx', 'pdf'] as const).map((kind) =>
          single && kind === 'pdf' ? null : (
            <button
              key={kind}
              type="button"
              className="text-button"
              disabled={exporting}
              aria-label={'Download ' + scope + ' ' + kind.toUpperCase()}
              onClick={() => download(kind, scope, records)}
            >
              {kind.toUpperCase()}
            </button>
          ),
        )}
      </span>
    );
  }
  function table(headers: string[], rows: ReactNode[][]) {
    return (
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={headers.length}>
                  <div className="empty">
                    <Search size={24} />
                    <h3>No records here yet</h3>
                    <p>Try a different search, or add a record to get started.</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  function badge(s: unknown) {
    return (
      <span
        data-status={String(s)}
        className={`badge ${['Open', 'Urgent', 'Outstanding', 'New'].includes(String(s)) ? 'cash' : ''}`}
      >
        {String(s)}
      </span>
    );
  }

  function unitTable() {
    return table(
      ['UNIT', 'TENANT', 'TYPE', 'MONTHLY RENT', 'STATUS', ''],
      shownUnits.map((u) => [
        <>
          {u.name}
          {edit('units', u)}
        </>,
        u.tenant,
        u.type,
        u.status === 'Non-lettable' ? '—' : money(Number(u.rent)),
        badge(u.status),
        <button
          className="text-button"
          aria-label={`View unit ${u.name}`}
          onClick={() => setDetail({ ...u, kind: 'Unit' })}
        >
          <ArrowUpRight size={15} />
        </button>,
      ]),
    );
  }

  const alerts = [
    { label: 'Overdue invoices', href: '/billing', count: overdue.length },
    { label: 'Leases ending within 90 days', href: '/tenants', count: upcoming.length },
    { label: 'Active repairs', href: '/maintenance', count: activeJobs.length },
    { label: 'Vouchers awaiting approval', href: '/vouchers', count: pending.length },
  ];
  function createRecord(key: string) {
    setSupplier(null);
    setError('');
    setModal(key);
    setMobile(false);
  }
  function inspectRecord(row: Row, kind: string) {
    const resident = data!.tenants.find((t) => t.id === row.tenant_id);
    const unit = data!.units.find((u) => u.id === (row.unit_id || resident?.unit_id));
    const propertyId = kind === 'Property' ? row.id : row.property_id || unit?.property_id;
    if (propertyId) setProperty(String(propertyId));
    const review = kind === 'Voucher' ? data!.reviews.find((r) => r.id === row.id) : null;
    setDetail({
      ...row,
      kind,
      ...(kind === 'Invoice'
        ? { tenant: resident?.name || '', paid: paid(row), balance: balance(row) }
        : {}),
      ...(review
        ? {
            signer: review.signer || '',
            signed_at: review.signed_at || '',
            ink: review.ink || '',
            reviewed_at: review.reviewed_at,
            note: review.note,
            decision: review.decision,
            reviewer: review.reviewer,
            status:
              review.decision === 'Rejected'
                ? 'Rejected'
                : row.status === 'Pending' && review.signer
                  ? 'Approved'
                  : row.status,
          }
        : {}),
    });
  }
  const starting =
    section === 'overview' &&
    writable &&
    !units.length &&
    !vouchers.length &&
    !data.expenses.some((e) => e.property_id === current.id);
  const stats = (
    <section className="metrics">
      {[
        ['Rental income', money(income), `${periodPayments.length} payments received`],
        ['Operating expenses', money(expenses), `${costs.length} expenses recorded`],
        ['Net owner income', money(net), `After ${Number(current.fee) / 100}% fee & expenses`],
        ['Occupancy', `${occupancy}%`, `${occupied} of ${lettable} lettable units occupied`],
      ].map((m, i) => {
        const Icon = [Banknote, Wallet, Landmark, DoorOpen][i];
        return (
          <Link
            href={['/payments', '/expenses', '/reports', '/properties'][i]}
            className={`metric ${i === 2 ? 'highlight' : ''}`}
            key={m[0]}
          >
            <div className="metric-label">
              <span>
                <Icon size={19} />
              </span>
              {m[0]}
              <ArrowUpRight size={15} />
            </div>
            <div className="metric-value">{m[1]}</div>
            <div className="metric-foot">{m[2]}</div>
          </Link>
        );
      })}
    </section>
  );

  const report = (
    <OwnerReport
      property={{ ...current, organizationName: account.organization.name }}
      month={month}
      start={start}
      period={period}
      income={income}
      expenses={expenses}
      fee={fee}
      net={net}
      costs={costs}
      payments={periodPayments}
      invoices={invoices}
      tenants={tenants}
      units={units}
      downloads={exportsFor('reports')}
    />
  );

  return (
    <>
      {mobile && (
        <button
          className="nav-scrim"
          aria-label="Dismiss navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={'side-rail ' + (mobile ? 'mobile-open ' : '') + (compact ? 'compact' : '')}>
        <button
          aria-label="Close navigation"
          className="nav-close"
          onClick={() => setMobile(false)}
        >
          <X size={20} />
        </button>
        <Link className="brand" href="/" onClick={() => setMobile(false)}>
          <LanaiLogo />
        </Link>
        <div className="workspace">
          <span className="workspace-icon">{account.organization.name[0].toUpperCase()}</span>
          <div>
            <select
              aria-label="Organization"
              value={account.organization.id}
              onChange={(e) => account.switchOrg(e.target.value)}
            >
              {account.organizations.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} / {o.role}
                </option>
              ))}
            </select>
            <small>{account.organization.role}</small>
          </div>
        </div>

        <button
          className="new-org-link"
          title="Create organization"
          aria-label="New organization"
          onClick={() => {
            setMobile(false);
            account.createOrg();
          }}
        >
          <Plus size={16} />
          <span>New organization</span>
        </button>
        <nav>
          {nav
            .filter(([key]) => key !== 'leases' || leaseAccess)
            .map(([key, label, Icon]) => (
              <Fragment key={key}>
                {['overview', 'invoices', 'maintenance', 'reports'].includes(key) && (
                  <div className="nav-label">
                    {
                      {
                        overview: 'Portfolio',
                        invoices: 'Finance',
                        maintenance: 'Operations',
                        reports: 'Workspace',
                      }[key as 'overview' | 'invoices' | 'maintenance' | 'reports']
                    }
                  </div>
                )}
                <Link
                  title={label}
                  aria-label={label}
                  onClick={() => setMobile(false)}
                  href={key === 'overview' ? '/' : `/${key}`}
                  className={section === key ? 'active' : ''}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                  {key === 'vouchers' && pending.length > 0 && <em>{pending.length}</em>}
                  {key === 'invoices' && open.length > 0 && <em>{open.length}</em>}
                </Link>
              </Fragment>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="profile">
            <b>{initials}</b>
            <div>
              {account.user.name}
              <small>{account.user.email}</small>
              <button className="text-button" onClick={account.logout}>
                Sign out
              </button>
            </div>
          </div>
        </div>
      </aside>
      <div className={'app lanai-desk ' + (compact ? 'folded' : '')} data-section={section}>
        <header>
          <button
            className="mobile-toggle icon-button"
            aria-label="Toggle menu"
            onClick={() => setMobile(!mobile)}
          >
            <Menu size={20} />
          </button>
          <button
            aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rail-toggle"
            onClick={() => setCompact(!compact)}
          >
            {compact ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
          </button>
          <div className="breadcrumb">
            Workspace <span>/</span>
            <strong>{nav.find((n) => n[0] === section)?.[1] || 'Not found'}</strong>
          </div>
          <WorkspaceTools
            key={section}
            data={data}
            property={current.id}
            open={!!modal || !!detail || !!revision}
            alerts={alerts}
            writable={writable && (!!current.id || canWrite('property'))}
            canWrite={canWrite}
            initials={initials}
            onCreate={createRecord}
            onSelect={inspectRecord}
          />
        </header>
        <main>
          {!title[section] ? (
            <div className="empty">
              <h1>Page not found</h1>
              <Link href="/">Return to overview</Link>
            </div>
          ) : (
            <>
              <div className="page-top">
                <div>
                  {section === 'overview' && (
                    <div className="eyebrow">
                      <CalendarDays size={14} />
                      {new Date().toLocaleDateString('en-GB', {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </div>
                  )}
                  <h1>
                    {section === 'overview'
                      ? 'Portfolio overview'
                      : nav.find((n) => n[0] === section)?.[1]}
                  </h1>
                  <p>
                    {section === 'overview'
                      ? account.organization.name +
                        '  /  ' +
                        data.properties.length +
                        ' ' +
                        (data.properties.length === 1 ? 'property' : 'properties') +
                        '  /  ' +
                        data.units.length +
                        ' units'
                      : title[section][1]}
                  </p>
                </div>
                {section === 'overview' ? (
                  <City />
                ) : action[section] &&
                  (current.id || section === 'properties' || section === 'crm') &&
                  canWrite(action[section]) &&
                  (section !== 'settings' || admin) ? (
                  <button
                    className="button dark"
                    onClick={() => {
                      setError('');
                      setSupplier(null);
                      setModal(action[section]);
                    }}
                  >
                    <Plus size={15} />
                    {labels[action[section]]}
                  </button>
                ) : null}
              </div>
              {section === 'overview' &&
                canWrite('property') &&
                (!current.id || !payments.length) && (
                  <Setup
                    property={current}
                    starting={starting}
                    data={{ ...data, units, tenants, invoices, payments }}
                    create={createRecord}
                  />
                )}
              {!current.id &&
                !(section === 'overview' && writable) &&
                section !== 'settings' &&
                section !== 'crm' && (
                  <section className="panel statement">
                    <h2>Welcome to {account.organization.name}</h2>
                    {writable ? (
                      <p>
                        Add your first property, then create its units to start managing leases.{' '}
                        {section !== 'properties' && (
                          <Link className="button" href="/properties">
                            Go to properties
                          </Link>
                        )}
                      </p>
                    ) : (
                      <p>No properties have been added yet.</p>
                    )}
                  </section>
                )}
              <div className="filter-row" hidden={starting && !current.id}>
                <div className="filter-group">
                  <Building2 size={15} />
                  <select
                    aria-label="Property"
                    value={current.id}
                    onChange={(e) => setProperty(e.target.value)}
                  >
                    {!current.id && <option value="">No properties yet</option>}
                    {data.properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {String(p.name)}
                      </option>
                    ))}
                  </select>
                </div>
                {section !== 'leases' && (
                  <>
                    <div className="filter-group">
                      <select
                        aria-label="Reporting range"
                        value={preset}
                        onChange={(e) => setPreset(e.target.value)}
                      >
                        <option value="1">Single month</option>
                        <option value="2">Last 2 months</option>
                        <option value="3">Last 3 months</option>
                        <option value="6">Last 6 months</option>
                        <option value="12">Last 12 months</option>
                        <option value="quarter">Calendar quarter</option>
                        <option value="ytd">Year to date</option>
                        <option value="year">Calendar year</option>
                        <option value="custom">Custom range</option>
                      </select>
                    </div>
                    {preset === 'custom' && (
                      <label className="filter-group">
                        From
                        <input
                          type="month"
                          min="1900-01"
                          max={anchor}
                          value={start}
                          onChange={(e) => {
                            if (e.target.value && e.target.validity.valid)
                              setCustom(e.target.value);
                          }}
                        />
                      </label>
                    )}
                    <label className="filter-group">
                      {preset === 'quarter' || preset === 'year'
                        ? 'Containing'
                        : preset === '1'
                          ? 'Month'
                          : 'Through'}
                      <input
                        aria-label="Reporting month"
                        type="month"
                        min="1900-01"
                        max="2200-12"
                        value={anchor}
                        onChange={(e) => {
                          if (e.target.value && e.target.validity.valid) setMonth(e.target.value);
                        }}
                      />
                    </label>
                    <strong className="period-label">{period}</strong>
                  </>
                )}
                {(current.id || section === 'crm') &&
                  !['leases', 'settings', 'reports'].includes(section) &&
                  exportsFor(section)}
              </div>
              {((section === 'settings' && admin) ||
                (['invoices', 'payments', 'billing'].includes(section) && canWrite('invoice'))) && (
                <SenderWarning mode={data.mail_runtime?.[0]?.mode} />
              )}
              {error && !modal && (
                <div className="error" role="alert">
                  {error}
                </div>
              )}
              {section !== 'leases' &&
                section !== 'reports' &&
                section !== 'settings' &&
                section !== 'crm' &&
                !!current.id &&
                !starting &&
                stats}

              {section === 'overview' && !!current.id && !starting && (
                <>
                  <div className="layout">
                    <CashTrend
                      key={current.id + month}
                      payments={payments}
                      costs={data.expenses.filter((e) => e.property_id === current.id)}
                      end={month}
                      rate={Number(current.fee)}
                    />
                    <UnitMap
                      key={current.id}
                      units={units}
                      tenants={tenants}
                      select={(r) => inspectRecord(r, 'Unit')}
                    />
                  </div>
                  {!!current.id && (
                    <div className="lanai-quick">
                      <Link href="/vouchers">
                        <FileText size={17} />
                        {pending.length} awaiting approval
                      </Link>
                      <Link href="/vouchers">
                        <Wallet size={17} />
                        {money(total(approved))} approved for payment
                      </Link>
                      <Link href="/billing">
                        <CalendarClock size={17} />
                        Rent billing{' '}
                        {data.billing.find((r) => r.id === current.id)?.enabled
                          ? 'active'
                          : 'paused'}
                      </Link>
                    </div>
                  )}
                  <section className="pulse">
                    <div>
                      <div className="eyebrow">TODAY</div>
                      <h2>Needs attention</h2>
                    </div>
                    <Link href="/invoices">
                      <Receipt />
                      <span>
                        <b>{money(overdue.reduce((sum, i) => sum + balance(i), 0))}</b>
                        {overdue.length} overdue invoices
                      </span>
                    </Link>
                    <Link href="/tenants">
                      <Users />
                      <span>
                        <b>{upcoming.length} leases</b>Ending within 90 days
                      </span>
                    </Link>
                    <Link href="/maintenance">
                      <Wrench />
                      <span>
                        <b>{activeJobs.length} active repairs</b>
                        {activeJobs.filter((j) => j.priority === 'Urgent').length} urgent
                      </span>
                    </Link>
                  </section>
                  {!!current.id && (
                    <LedgerHighlights
                      costs={costs}
                      payments={periodPayments}
                      invoices={invoices}
                      tenants={tenants}
                      select={inspectRecord}
                      period={period}
                    />
                  )}
                  {!!current.id && (
                    <Portfolio
                      data={data}
                      start={start}
                      end={month}
                      selected={current.id}
                      select={setProperty}
                    />
                  )}
                  <section className="panel table-panel">
                    <div className="panel-head">
                      <h2>Your units, at a glance</h2>
                      <Link className="text-button" href="/properties">
                        Manage units ↗
                      </Link>
                    </div>
                    {unitTable()}
                  </section>
                  {months.length > 1 && (
                    <section className="panel table-panel">
                      <div className="panel-head">
                        <h2>Monthly performance</h2>
                        <span className="badge">{period}</span>
                      </div>
                      {table(
                        ['MONTH', 'RECEIPTS', 'EXPENSES', 'MANAGEMENT FEE', 'OWNER INCOME'],
                        months.map((r) =>
                          r.map((v) => (typeof v === 'number' ? money(v * 100) : v)),
                        ),
                      )}
                    </section>
                  )}
                  <section className="report-banner">
                    <FileText size={30} />
                    <div>
                      <h2>Your statement is ready.</h2>
                      <p>From rent collected to owner income.</p>
                    </div>
                    <Link className="button" href="/reports">
                      View statement ↗
                    </Link>
                  </section>
                </>
              )}

              {section === 'properties' && (
                <>
                  <div className="property-grid">
                    {data.properties.map((p, index) => (
                      <button
                        className={`property-card ${p.id === current.id ? 'chosen' : ''}`}
                        key={p.id}
                        onClick={() => setProperty(p.id)}
                      >
                        <div className="building-illustration">
                          <City variant={index} />
                        </div>
                        <h2>{String(p.name)}</h2>
                        <p>{String(p.address)}</p>
                        <span>
                          {data.units.filter((u) => u.property_id === p.id).length} units ·{' '}
                          {Number(p.fee) / 100}% management fee
                        </span>
                      </button>
                    ))}
                  </div>
                  <section className="panel table-panel">
                    <div className="panel-head">
                      <h2>Units at {String(current.name)}</h2>
                      {exportsFor('units')}
                      {current.id && edit('properties', current)}
                      <button
                        disabled={!canWrite('unit') || !current.id}
                        className="button"
                        onClick={() => setModal('unit')}
                      >
                        <Plus size={14} />
                        Add unit
                      </button>
                    </div>
                    {unitTable()}
                  </section>
                </>
              )}

              {section === 'billing' && !!current.id && (
                <BillingPanel
                  rule={data.billing.find((r) => r.id === current.id)}
                  property={current}
                  admin={admin}
                  tenants={tenants}
                  reminders={reminders}
                  balance={balance}
                  busy={busy}
                  command={command}
                  automatic={
                    data.rent_runs.filter((r) => tenants.some((t) => t.id === r.tenant_id)).length
                  }
                />
              )}
              {section === 'suppliers' && !!current.id && (
                <>
                  <section className="panel table-panel">
                    <div className="panel-head">
                      <h2>Suppliers / {current.name}</h2>
                      <input
                        type="search"
                        aria-label="Search suppliers"
                        placeholder="Search suppliers"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </div>
                    {table(
                      ['SUPPLIER', 'CONTACT', 'OUTSTANDING', 'PAID IN PERIOD', 'ACTIONS'],
                      matching(suppliers).map((r) => {
                        const linked = vouchers.filter((v) => v.supplier_id === r.id);
                        return [
                          <span className="pv-stack">
                            <b>{r.name}</b>
                            {r.category}
                            {!r.active && ' / Archived'}
                          </span>,
                          <span className="pv-stack">
                            {r.phone}
                            <small>{r.email}</small>
                          </span>,
                          money(
                            total(
                              linked.filter((v) =>
                                ['Pending', 'Approved'].includes(String(v.status)),
                              ),
                            ),
                          ),
                          money(
                            total(linked.filter((v) => v.status === 'Paid' && includes(v.paid_on))),
                          ),
                          <div className="pv-actions">
                            <button
                              className="text-button"
                              onClick={() => setHistoryId(historyId === r.id ? '' : r.id)}
                            >
                              History
                            </button>
                            {writable && (
                              <button
                                className="text-button"
                                onClick={() => {
                                  setSupplier(r);
                                  setModal('supplier');
                                }}
                              >
                                Edit
                              </button>
                            )}
                            {writable && !!r.active && (
                              <button
                                className="button"
                                onClick={() => {
                                  setSupplier(r);
                                  setModal('voucher');
                                }}
                              >
                                New voucher
                              </button>
                            )}
                            {admin && (
                              <button
                                className="text-button"
                                disabled={busy}
                                onClick={() =>
                                  command({
                                    action: 'supplier-status',
                                    id: r.id,
                                    active: !r.active,
                                  })
                                }
                              >
                                {r.active ? 'Archive' : 'Restore'}
                              </button>
                            )}
                          </div>,
                        ];
                      }),
                    )}
                  </section>
                  {suppliers.some((r) => r.id === historyId) && (
                    <section className="panel table-panel">
                      <div className="panel-head">
                        <h2>{suppliers.find((r) => r.id === historyId)?.name} / All vouchers</h2>
                        {exportsFor('supplierHistory')}
                      </div>
                      {table(
                        ['VOUCHER', 'ISSUED', 'PURPOSE', 'STATUS', 'AMOUNT'],
                        vouchers
                          .filter((v) => v.supplier_id === historyId)
                          .map((v) => [
                            <button className="text-button" onClick={() => voucherFile(v)}>
                              {v.id}
                            </button>,
                            v.date,
                            v.description,
                            v.status,
                            money(Number(v.amount)),
                          ]),
                      )}
                    </section>
                  )}
                </>
              )}
              {section === 'vouchers' && (
                <section className="voucher-strip">
                  <div>
                    <small>AWAITING APPROVAL / ALL DATES</small>
                    <strong>{money(total(pending))}</strong>
                    <span>
                      {pending.length} pending / {money(total(approved))} approved
                    </span>
                  </div>
                  <div>
                    <small>PAID / {period}</small>
                    <strong>{money(total(register.filter((v) => v.status === 'Paid')))}</strong>
                    <Link href="/expenses">View linked expenses</Link>
                  </div>
                  <div>
                    <small>SHOW VOUCHERS</small>
                    <select
                      aria-label="Voucher status"
                      value={voucherFilter}
                      onChange={(e) => setVoucherFilter(e.target.value)}
                    >
                      {['All', 'Pending', 'Approved', 'Rejected', 'Paid', 'Cancelled'].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                    <span>
                      {['Pending', 'Approved'].includes(voucherFilter)
                        ? 'Open vouchers across all dates'
                        : 'By payment date or issue date'}
                    </span>
                  </div>
                </section>
              )}
              {section === 'leases' &&
                (leaseAccess ? (
                  <LeaseAgreements
                    key={current.id}
                    org={account.organization.id}
                    tenants={tenants}
                    leases={data.leases}
                    units={units}
                    property={current}
                    organization={account.organization.name}
                    registerExports={(rows) => exportsFor('register', rows)}
                    edit={(l) => edit('leases', l)}
                    exportsFor={(rows) => exportsFor('leases', rows)}
                    copies={data.signed_leases}
                    command={command}
                    busy={busy}
                  />
                ) : (
                  <p>Lease access required.</p>
                ))}
              {section === 'payments' && (
                <CollectionHistory
                  exportsFor={(rows) => exportsFor('collections', rows)}
                  key={current.id}
                  rows={data.collections
                    .filter((c) => invoices.some((i) => i.id === c.invoice_id))
                    .reverse()}
                  org={account.organization.id}
                  canReview={admin || role === 'accountant'}
                  command={command}
                  busy={busy}
                />
              )}
              {[
                'tenants',
                'invoices',
                'payments',
                'vouchers',
                'expenses',
                'maintenance',
                'crm',
              ].includes(section) && (
                <section className="panel table-panel">
                  <div className="panel-head">
                    <h2>{nav.find((n) => n[0] === section)?.[1]}</h2>
                    <div className="search">
                      <Search size={14} />
                      <input
                        aria-label="Search records"
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search records…"
                      />
                    </div>
                  </div>

                  {section === 'tenants' &&
                    table(
                      ['TENANT', 'CONTACT', 'UNIT', 'LEASE START', 'LEASE END', ''],
                      matching(tenants).map((t) => [
                        <span className="tenant">
                          <span className="tenant-avatar">
                            {String(t.name)
                              .split(' ')
                              .map((n) => n[0])
                              .join('')
                              .slice(0, 2)}
                          </span>
                          {String(t.name)}
                        </span>,
                        <>
                          {t.email}
                          {edit('tenants', t)}
                        </>,
                        find('units', t.unit_id),
                        t.start,
                        t.end,
                        <button
                          className="text-button"
                          onClick={() => setDetail({ ...t, kind: 'Tenant' })}
                        >
                          View details ↗
                        </button>,
                      ]),
                    )}

                  {section === 'invoices' &&
                    table(
                      ['INVOICE', 'TENANT', 'DUE DATE', 'AMOUNT', 'BALANCE', 'STATUS', 'EMAIL', ''],
                      shownInvoices.map((i) => [
                        <>
                          {i.id}
                          {edit(i.draft ? 'drafts' : 'invoices', i)}
                        </>,
                        i.tenant,
                        i.due,
                        money(Number(i.amount)),
                        i.draft ? '-' : money(balance(i)),
                        badge(
                          i.draft
                            ? 'Draft'
                            : balance(i) === 0
                              ? 'Paid'
                              : paid(i) > 0
                                ? 'Part paid'
                                : 'Outstanding',
                        ),
                        <Delivery
                          row={i}
                          logs={data.deliveries}
                          tenant={tenants.find((t) => t.id === i.tenant_id)}
                          writable={canWrite('invoice')}
                          busy={busy}
                          command={command}
                          draft={!!i.draft}
                        />,
                        !i.draft && (
                          <button
                            className="text-button"
                            onClick={() =>
                              setDetail({
                                ...i,
                                kind: 'Invoice',
                                paid: paid(i),
                                balance: balance(i),
                              })
                            }
                          >
                            View invoice ↗
                          </button>
                        ),
                      ]),
                    )}

                  {section === 'payments' &&
                    table(
                      ['REFERENCE', 'INVOICE', 'METHOD', 'RECEIVED', 'AMOUNT', 'RECEIPT'],
                      matching(periodPayments).map((p) => [
                        <span className="pv-stack">
                          {p.reference}
                          {edit('payments', p)}
                          <small>{data.collections.find((c) => c.id === p.id)?.receipt}</small>
                        </span>,
                        p.invoice_id,
                        badge(p.method),
                        p.date,
                        money(Number(p.amount)),
                        <Delivery
                          receipt
                          row={p}
                          logs={data.deliveries}
                          tenant={tenants.find(
                            (t) => t.id === invoices.find((i) => i.id === p.invoice_id)?.tenant_id,
                          )}
                          writable={canWrite('invoice')}
                          busy={busy}
                          command={command}
                        />,
                      ]),
                    )}

                  {section === 'vouchers' &&
                    table(
                      ['VOUCHER', 'PAYEE / PURPOSE', 'AMOUNT', 'STATUS', 'ACTIONS'],
                      shownVouchers.map((v) => [
                        <span className="pv-stack">
                          <button
                            className="text-button"
                            onClick={() => setDetail({ ...v, kind: 'Voucher' })}
                          >
                            {v.id}
                          </button>
                          {v.paid_on || v.date}
                        </span>,
                        <span className="pv-stack">
                          <b>{v.payee}</b>
                          {v.category} {v.expense_type && '/ ' + v.expense_type} / {v.description}
                        </span>,
                        money(Number(v.amount)),
                        <span className="pv-stack">
                          {badge(String(v.status))}
                          <small>By {v.prepared_by}</small>
                          {v.reviewer && (
                            <small>
                              {v.decision} by {v.reviewer} {v.note}
                            </small>
                          )}
                          {v.signer && <small>Signed by {v.signer}</small>}
                          {v.status === 'Pending' && v.decision && (
                            <small>Owner signature required</small>
                          )}
                          {v.reference}
                        </span>,
                        <div className="pv-actions">
                          {exportsFor('voucher', [v])}
                          {v.status === 'Pending' && !v.decision && edit('vouchers', v)}
                          <button className="text-button" onClick={() => voucherFile(v)}>
                            Voucher PDF
                          </button>
                          <button className="text-button" onClick={() => printVoucher(v)}>
                            Print voucher
                          </button>
                          {owner && v.status === 'Pending' && (
                            <>
                              <button
                                className="button dark"
                                disabled={busy}
                                onClick={() => {
                                  setError('');
                                  setSigning(v);
                                  setModal('review');
                                }}
                              >
                                Approve
                              </button>
                              {!v.decision && (
                                <button
                                  className="text-button"
                                  disabled={busy}
                                  onClick={() => {
                                    const note = prompt('Reason for rejecting ' + v.id);
                                    if (note?.trim())
                                      command({
                                        action: 'review',
                                        id: v.id,
                                        decision: 'Rejected',
                                        revision_id: v.revision_id || '',
                                        note,
                                      });
                                  }}
                                >
                                  Reject
                                </button>
                              )}
                            </>
                          )}
                          {admin && (v.status === 'Pending' || v.status === 'Approved') && (
                            <>
                              {v.status === 'Approved' && (
                                <button
                                  className="button dark"
                                  disabled={busy}
                                  onClick={() => {
                                    setSettling(v);
                                    setError('');
                                    setModal('settle');
                                  }}
                                >
                                  Mark paid
                                </button>
                              )}
                              <button
                                disabled={busy}
                                className="text-button"
                                onClick={() => {
                                  if (
                                    confirm(
                                      'Cancel ' +
                                        v.id +
                                        ' for ' +
                                        v.payee +
                                        '? This cannot be undone.',
                                    )
                                  )
                                    command({ action: 'cancel-voucher', id: v.id });
                                }}
                              >
                                Cancel
                              </button>
                            </>
                          )}
                        </div>,
                      ]),
                    )}
                  {section === 'expenses' &&
                    table(
                      ['CATEGORY', 'TYPE', 'DESCRIPTION', 'DATE', 'AMOUNT', 'VOUCHER / PAYEE'],
                      matching(costs).map((e) => [
                        <>
                          {e.category}
                          {!e.voucher && edit('expenses', e)}
                        </>,
                        e.expense_type || '-',
                        e.description,
                        e.date,
                        money(Number(e.amount)),
                        e.voucher ? (
                          <button
                            className="text-button"
                            onClick={() => voucherFile(voucherFor.get(e.id)!)}
                          >
                            {e.voucher} / {e.payee}
                          </button>
                        ) : (
                          'Direct expense'
                        ),
                      ]),
                    )}

                  {section === 'maintenance' &&
                    table(
                      ['REQUEST', 'UNIT', 'PRIORITY', 'STATUS', 'UPDATE'],
                      matching(jobs).map((m) => [
                        <>
                          {m.title}
                          {edit('maintenance', m)}
                        </>,
                        find('units', m.unit_id),
                        badge(m.priority),
                        badge(m.status),
                        <select
                          aria-label={`Status for ${m.title}`}
                          disabled={busy || !canWrite('resolve')}
                          value={String(m.status)}
                          onChange={(e) =>
                            command({ action: 'resolve', id: m.id, status: e.target.value })
                          }
                        >
                          {['Open', 'In progress', 'Resolved'].map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>,
                      ]),
                    )}

                  {section === 'crm' &&
                    table(
                      ['NAME', 'EMAIL', 'INTEREST', 'STAGE'],
                      matching(data.leads).map((l) => [
                        <>
                          {l.name}
                          {edit('leads', l)}
                        </>,
                        l.email,
                        l.interest,
                        <select
                          aria-label={`Stage for ${l.name}`}
                          disabled={busy || !canWrite('lead')}
                          value={String(l.status)}
                          onChange={(e) =>
                            command({ action: 'lead-status', id: l.id, status: e.target.value })
                          }
                        >
                          {['New', 'Contacted', 'Viewing', 'Converted'].map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>,
                      ]),
                    )}
                </section>
              )}

              {section === 'reports' && !!current.id && report}
              {section === 'settings' && (
                <>
                  <OrganizationSettings properties={data.properties} />
                  {admin && (
                    <section className="panel table-panel">
                      <div className="panel-head">
                        <h2>Edit history ? Latest 100 changes</h2>
                        {exportsFor('history')}
                      </div>
                      {table(historySheet().headers, historySheet().rows)}
                    </section>
                  )}
                  {admin && (
                    <EmailSettings
                      settings={data.mail_settings[0]}
                      busy={busy}
                      command={command}
                      organization={account.organization.name}
                    />
                  )}
                  <section className="panel statement">
                    <h2>Workspace configuration</h2>
                    <div className="setting-row">
                      <div>
                        <h3>Management fee</h3>
                        <p>Applied to rental receipts for {String(current.name)}.</p>
                      </div>
                      <strong>{Number(current.fee) / 100}%</strong>
                    </div>
                    <div className="setting-row">
                      <div>
                        <h3>Workspace database</h3>
                        <p>Records are saved separately for this organization.</p>
                      </div>
                      <span className="badge">Connected</span>
                    </div>
                    <div className="setting-row">
                      <div>
                        <h3>Organization isolation</h3>
                        <p>
                          Organization membership and roles are checked on every server request.
                        </p>
                      </div>
                      <span className="badge cash">Access controlled</span>
                    </div>
                  </section>
                  <section className="panel table-panel">
                    <div className="panel-head">
                      <h2>Recent workspace activity</h2>
                      {exportsFor('settings')}
                    </div>
                    {table(
                      ['ACTION', 'TIME'],
                      [...data.activity]
                        .reverse()
                        .slice(0, 15)
                        .map((a) => [a.message, new Date(String(a.date)).toLocaleString()]),
                    )}
                  </section>
                </>
              )}
            </>
          )}

          <footer>
            <span>Lanai / Made for the way you manage.</span>
            <span>USD · {account.organization.name}</span>
          </footer>
        </main>
      </div>

      {!!current.id && !modal && !revision && !detail && !mobile && (
        <Shamim
          key={[account.organization.id, role, current.id, period].join('/')}
          org={account.organization.id}
          property={String(current.name)}
          context={{
            role,
            period,
            register: leaseRegister(
              tenants,
              units,
              data.leases,
              data.signed_leases,
              undefined,
              current,
            ),
            units,
            jobs,
            vouchers,
            balances: open.map((i) => ({
              tenant: find('tenants', i.tenant_id),
              tenantId: String(i.tenant_id),
              due: String(i.due),
              balance: balance(i),
            })),
            income,
            expenses,
            net,
            costs,
            payments: periodPayments,
          }}
        />
      )}
      {revision && (
        <RevisionDialog
          revision={revision}
          command={command}
          close={() => {
            setRevision(null);
            setError('');
          }}
          busy={busy}
          error={error}
        />
      )}
      {modal && (
        <div className="modal-backdrop">
          <section
            className={modal === 'payment' ? 'modal collection-modal' : 'modal'}
            role="dialog"
            aria-modal="true"
            aria-label={labels[modal]}
          >
            <button
              className="close"
              aria-label="Close dialog"
              onClick={() => {
                setModal('');
                setRevision(null);
                setError('');
              }}
            >
              <X size={20} />
            </button>
            <div className="eyebrow">YOUR WORKSPACE</div>
            <h2>{modal === 'supplier' && supplier ? 'Edit supplier' : labels[modal]}</h2>
            <p>Changes are saved to your organization.</p>
            <form onSubmit={submit}>
              {['unit', 'supplier', 'voucher', 'expense', 'fee'].includes(modal) && (
                <input type="hidden" name="property_id" value={current.id} />
              )}
              {modal === 'property' && (
                <>
                  <Field name="name" label="Property name" />
                  <Field name="address" label="Address" />
                </>
              )}
              {modal === 'unit' && <UnitFields />}
              {modal === 'review' && signing && (
                <SignVoucher
                  voucher={signing}
                  name={account.user.name}
                  amount={money(Number(signing.amount))}
                />
              )}
              {modal === 'tenant' && (
                <>
                  <Field name="name" label="Full name" />
                  <Field name="email" label="Email" type="email" />
                  <Field name="phone" label="Phone" required={false} />
                  <Select
                    name="unit_id"
                    label="Available unit"
                    options={units
                      .filter((u) => u.status === 'Available')
                      .map((u) => [u.id, String(u.name)])}
                  />
                  <div className="form-grid">
                    <Field name="start" label="Lease start" type="date" value={today()} />
                    <Field name="end" label="Lease end" type="date" />
                  </div>
                </>
              )}
              {modal === 'invoice' && (
                <>
                  <Select
                    name="tenant_id"
                    label="Tenant"
                    options={tenants.map((t) => [t.id, t.name + ' / ' + t.email])}
                  />
                  <Field name="description" label="Description" value="Monthly rent" />
                  <Field name="amount" label="Amount (USD)" type="number" />
                  <Field name="due" label="Due date" type="date" value={today()} />
                </>
              )}
              {modal === 'payment' && (
                <CollectionForm
                  invoices={open.map((i) => {
                    const tenant = find('tenants', i.tenant_id);
                    const unit = find('units', tenants.find((t) => t.id === i.tenant_id)?.unit_id);
                    return {
                      id: i.id,
                      tenant,
                      unit,
                      label: [i.id, tenant, unit, money(balance(i))].join(' / '),
                    };
                  })}
                />
              )}
              {modal === 'settle' && settling && (
                <>
                  <input type="hidden" name="id" value={settling.id} />
                  <div className="pv-summary">
                    <strong>
                      {settling.id} / {settling.payee}
                    </strong>
                    <p>{settling.description}</p>
                    <b>{money(Number(settling.amount))}</b>
                    <p>
                      Record a payment you already made. This creates one expense and does not
                      transfer money.
                    </p>
                  </div>
                  <Select
                    name="method"
                    label="Payment method"
                    options={['Cash', 'Bank transfer', 'Mobile money', 'Cheque'].map((s) => [s, s])}
                  />
                  <Field
                    name="reference"
                    label="Transaction or receipt reference"
                    value={settling.id}
                  />
                  <Field
                    name="date"
                    label="Paid on"
                    type="date"
                    value={today()}
                    min={String(settling.date)}
                    max={today()}
                  />
                </>
              )}
              {modal === 'supplier' && (
                <>
                  {supplier && <input type="hidden" name="id" value={supplier.id} />}
                  <Field name="name" label="Supplier name" value={String(supplier?.name || '')} />
                  <Field
                    name="category"
                    label="Service category"
                    value={String(supplier?.category || '')}
                  />
                  <Field
                    name="phone"
                    label="Phone"
                    type="tel"
                    required={false}
                    value={String(supplier?.phone || '')}
                  />
                  <Field
                    name="email"
                    label="Contact email"
                    type="email"
                    required={false}
                    value={String(supplier?.email || '')}
                  />
                </>
              )}
              {modal === 'voucher' && (
                <>
                  <label className="field">
                    Saved supplier
                    <select
                      name="supplier_id"
                      value={supplier?.id || ''}
                      onChange={(e) =>
                        setSupplier(suppliers.find((r) => r.id === e.target.value) || null)
                      }
                    >
                      <option value="">One-time payee</option>
                      {suppliers
                        .filter((r) => r.active)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  {supplier ? (
                    <input type="hidden" name="payee" value={supplier.name} />
                  ) : (
                    <Field name="payee" label="Payee or supplier" />
                  )}
                  <ExpenseOptions
                    key={supplier?.id || 'new'}
                    initial={String(supplier?.category || '')}
                    categories={categories}
                  />
                  <Field name="description" label="Payment purpose" />
                  <Field name="amount" type="number" label="Amount (USD)" />
                  <Field name="date" label="Issue date" type="date" value={today()} max={today()} />
                </>
              )}
              {modal === 'expense' && (
                <>
                  <ExpenseOptions categories={categories} />
                  <Field name="description" label="Description" />
                  <Field name="amount" label="Amount (USD)" type="number" />
                  <Field name="date" label="Expense date" type="date" value={today()} />
                </>
              )}
              {modal === 'maintenance' && (
                <>
                  <Select
                    name="unit_id"
                    label="Unit"
                    options={units.map((u) => [u.id, String(u.name)])}
                  />
                  <Field name="title" label="What needs attention?" />
                  <Select
                    name="priority"
                    label="Priority"
                    options={['Low', 'Normal', 'Urgent'].map((s) => [s, s])}
                  />
                </>
              )}
              {modal === 'lead' && (
                <>
                  <Field name="name" label="Full name" />
                  <Field name="email" label="Email" type="email" />
                  <Field name="interest" label="Interested in" />
                </>
              )}
              {modal === 'fee' && (
                <Field
                  name="fee"
                  label="Management fee (%)"
                  type="number"
                  value={String(Number(current.fee) / 100)}
                  min="0"
                  max="100"
                />
              )}
              {error && (
                <div className="error" role="alert">
                  {error}
                </div>
              )}
              {modal === 'invoice' && (
                <p>
                  Drafts stay out of balances and reminders. Save &amp; Send emails the tenant a
                  PDF.
                </p>
              )}
              {modal === 'payment' && !!data.mail_settings[0]?.receipts && (
                <p>
                  A PDF receipt will be emailed when the payment is posted. Cheques must clear
                  first.
                </p>
              )}
              <div className="form-actions">
                <button type="button" className="button" onClick={() => setModal('')}>
                  Cancel
                </button>
                {modal === 'invoice' && (
                  <>
                    <button className="button" disabled={busy} value="draft">
                      Save as Draft
                    </button>
                    <button className="button" disabled={busy} value="save">
                      Save only
                    </button>
                  </>
                )}
                <button className="button dark" disabled={busy} value="send">
                  {busy ? <LoaderCircle size={15} className="spin" /> : <Check size={15} />}
                  {modal === 'payment'
                    ? 'Confirm payment'
                    : modal === 'invoice'
                      ? 'Save & Send'
                      : modal === 'review'
                        ? 'Sign and approve'
                        : modal === 'settle'
                          ? 'Confirm payment'
                          : 'Save ' + (modal === 'tenant' ? 'tenant & lease' : modal)}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {detail && (
        <div className="modal-backdrop">
          <section
            className={detail.kind === 'Voucher' ? 'modal pv-document' : 'modal'}
            role="dialog"
            aria-modal="true"
            aria-label={`${detail.kind} details`}
          >
            <button className="close" aria-label="Close dialog" onClick={() => setDetail(null)}>
              <X size={20} />
            </button>
            <div className="eyebrow">
              {detail.kind === 'Voucher'
                ? account.organization.name + ' / Payment voucher'
                : String(detail.kind)}{' '}
              / {String(current.name)}
            </div>
            <h2>{String(detail.name || detail.id)}</h2>
            {Object.entries(detail)
              .filter(
                ([k, v]) =>
                  v != null &&
                  v !== '' &&
                  !(k === 'rent' && detail.status === 'Non-lettable') &&
                  ![
                    'draft',
                    'kind',
                    'id',
                    'name',
                    'property_id',
                    'revision_id',
                    'prepared_id',
                    'closed_id',
                    'expense_id',
                    'ink',
                    'signer',
                    'signed_at',
                    'supplier_id',
                  ].includes(k),
              )
              .map(([k, v]) => (
                <div className="detail-row" key={k}>
                  <span>{k.replaceAll('_', ' ')}</span>
                  <strong>
                    {k === 'fee'
                      ? Number(v) / 100 + '%'
                      : k === 'active'
                        ? v
                          ? 'Yes'
                          : 'No'
                        : ['amount', 'rent', 'paid', 'balance'].includes(k)
                          ? money(Number(v))
                          : String(v)}
                  </strong>
                </div>
              ))}
            {detail.kind === 'Unit' && edit('units', detail)}
            {detail.kind === 'Tenant' && leaseAccess && (
              <Link
                className="button dark"
                href={'/leases?tenant=' + detail.id}
                onClick={() => setDetail(null)}
              >
                Lease agreements
              </Link>
            )}
            {detail.kind === 'Voucher' && (
              <>
                <VoucherSignature voucher={detail} />
                <div className="pv-print-actions">
                  {exportsFor('voucher', [detail])}
                  <button className="button dark" onClick={() => window.print()}>
                    Print voucher
                  </button>
                  <button className="button" onClick={() => voucherFile(detail)}>
                    Voucher PDF
                  </button>
                </div>
              </>
            )}
            {detail.kind === 'Invoice' && exportsFor('invoice', [detail])}
            {detail.kind === 'Invoice' && (
              <button
                className="button dark"
                onClick={async () => {
                  const { invoicePdf } = await import('./report-download');
                  await invoicePdf(account.organization.name, String(current.name), detail);
                }}
              >
                <FileText size={15} />
                Download invoice PDF
              </button>
            )}
          </section>
        </div>
      )}
      {notice && (
        <div className="toast" role="status">
          <Check size={16} />
          {notice}
        </div>
      )}
    </>
  );
}

function UnitFields() {
  const [off, setOff] = useState(false);
  return (
    <>
      <Field name="name" label="Unit number / name" />
      <Select
        name="type"
        label="Unit type"
        options={['Studio', 'One bedroom', 'Two bedroom', 'Three bedroom', 'Other'].map((s) => [
          s,
          s,
        ])}
      />
      <label className="pv-unit-toggle">
        <input
          name="non_lettable"
          type="checkbox"
          value="yes"
          checked={off}
          onChange={(e) => setOff(e.target.checked)}
        />
        Non-lettable unit
      </label>
      {off ? (
        <p>This unit has no rent and cannot be assigned to a tenant.</p>
      ) : (
        <Field name="rent" label="Monthly rent (USD)" type="number" />
      )}
    </>
  );
}

function Field({
  name,
  label,
  type = 'text',
  value,
  required = true,
  min,
  max,
}: {
  name: string;
  label: string;
  type?: string;
  value?: string;
  required?: boolean;
  min?: string;
  max?: string;
}) {
  return (
    <label className="field">
      {label}
      <input
        aria-label={label}
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        min={min ?? (type === 'number' ? '0.01' : undefined)}
        max={max}
        step={type === 'number' ? '0.01' : undefined}
        maxLength={250}
      />
    </label>
  );
}

function Select({ name, label, options }: { name: string; label: string; options: string[][] }) {
  return (
    <label className="field">
      {label}
      <select aria-label={label} name={name} required defaultValue="">
        <option value="" disabled>
          {options.length ? 'Choose an option' : 'No records available'}
        </option>
        {options.map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
