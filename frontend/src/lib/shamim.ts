import { day, expiring, type Entry, type Row } from './lease-register';

export const topics = [
  'expiring',
  'expired',
  'unsigned',
  'signed',
  'prepare',
  'vacancy',
  'occupancy',
  'arrears',
  'outstanding',
  'payments',
  'expenses',
  'net',
  'vouchers',
  'maintenance',
  'exports',
  'help',
  'unknown',
] as const;
export type Topic = (typeof topics)[number];
export function identify(question: string): Topic {
  const q = question.toLowerCase();
  if (/\b(export|download|csv|excel|xlsx|pdf)\b/.test(q)) return 'exports';
  if (
    /\b(how do i|how can i|create|write|prepare|upload|print|renew)\b/.test(q) &&
    /lease|agreement|contract/.test(q)
  )
    return 'prepare';
  if (
    /unsigned|not signed|haven't signed|awaiting signature|missing signature|needs? (a )?signature/.test(
      q,
    )
  )
    return 'unsigned';
  if (/\bsigned\b/.test(q)) return 'signed';
  if (/\b(expired|ended|lapsed)\b/.test(q) && /lease|agreement|tenan|contract/.test(q))
    return 'expired';
  if (/expir|renewal|leases? (are |will )?(end|due)|ending soon/.test(q)) return 'expiring';
  if (/vacan|empty|available units?|unoccupied/.test(q)) return 'vacancy';
  if (/occup|how many units/.test(q)) return 'occupancy';
  if (/overdue|arrears|late rent|behind on rent|past due/.test(q)) return 'arrears';
  if (/outstanding|unpaid|owes?|balances? due/.test(q) && !q.includes('voucher'))
    return 'outstanding';
  if (/voucher/.test(q)) return 'vouchers';
  if (/repair|maintenance|work order/.test(q) && !/expense|spen[dt]|cost/.test(q))
    return 'maintenance';
  if (/net income|net owner|profit|owner income/.test(q)) return 'net';
  if (/expense|spen[dt]|costs/.test(q)) return 'expenses';
  if (
    /payments?|receipts?|rent (was |have we |did we )?(collect|receiv)|rental income|collected/.test(
      q,
    )
  )
    return 'payments';
  if (/^(hi|hey|help|hello|what can you do|who are you)( shamim)?[?!. ]*$/.test(q)) return 'help';
  return 'unknown';
}

export type Context = {
  role: string;
  period: string;
  register: Entry[];
  units: Row[];
  jobs: Row[];
  vouchers: Row[];
  balances: { tenantId: string; tenant: string; due: string; balance: number }[];
  income: number;
  expenses: number;
  net: number;
  costs: Row[];
  payments: Row[];
};
type Answer = { text: string; href?: string; label?: string };
const usd = (cents: number) =>
  (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const list = (rows: string[]) =>
  rows.length
    ? '\n' +
      rows.slice(0, 8).join('\n') +
      (rows.length > 8 ? '\nAnd ' + (rows.length - 8) + ' more.' : '')
    : '';
// Resolve names and unit references in the browser before asking the model.
export function residentAnswer(question: string, c: Context): Answer | undefined {
  const normalize = (text: string) =>
    text
      .toLowerCase()
      .replace(/['\u2019]s\b/g, '')
      .replace(/[^\p{L}\p{N}-]+/gu, ' ')
      .trim();
  const q = ' ' + normalize(question) + ' ';
  if (
    !/\b(lease|rent|tenant|owe|owes|balance|arrears|expires|expiry|contract|lives|occupies|agreement|due)\b/.test(
      q,
    )
  )
    return;
  const matches = c.register.filter((t) => {
    const name = normalize(String(t.name));
    return (
      (name.length > 1 && q.includes(' ' + name + ' ')) ||
      q.includes(' unit ' + normalize(String(t.unit)) + ' ')
    );
  });
  if (matches.length > 1)
    return { text: 'More than one tenant matches. Please ask about one unit at a time.' };
  const t = matches[0];
  if (!t) {
    if (/\bunit\s+\S+/.test(q) && !/\b(available|vacant|occupancy)\b/.test(q))
      return {
        text: "I could not match that unit to a tenant at this property. Try the tenant's full name or a unit number from the register.",
        href: '/tenants',
        label: 'View tenants',
      };
    return;
  }
  const access = ['owner', 'admin', 'editor'].includes(c.role);
  const balance = c.balances.filter((r) => r.tenantId === t.id).reduce((s, r) => s + r.balance, 0);
  return {
    text:
      t.name +
      ' / Unit ' +
      t.unit +
      '\nTerm: ' +
      t.start +
      ' to ' +
      t.end +
      '\nMonthly rent: ' +
      usd(Number(t.rent)) +
      '\nOutstanding across all dates: ' +
      usd(balance) +
      (access ? '\nAgreement: ' + t.stage : ''),
    href: access ? '/leases?tenant=' + encodeURIComponent(t.id) : '/tenants',
    label: access ? 'Open lease' : 'Open tenants',
  };
}
export function answer(topic: Topic, c: Context, q: string): Answer {
  const today = day();
  const { role, period, register } = c;
  const canLease = ['owner', 'admin', 'editor'].includes(role);
  const leaseLink = canLease
    ? { href: '/leases', label: 'Open leases' }
    : { href: '/tenants', label: 'Open tenants' };
  const restricted = { text: 'That information is unavailable for your role.' };
  const days = Math.min(3650, Number(q.match(/\b(\d{1,4})\s*days?\b/i)?.[1] ?? 90));
  if (['unsigned', 'signed', 'prepare'].includes(topic) && !canLease) return restricted;
  if (
    (['expenses', 'net', 'vouchers'].includes(topic) && role === 'caretaker') ||
    (topic === 'vouchers' && role === 'landlord')
  )
    return restricted;
  switch (topic) {
    case 'expiring':
    case 'expired':
    case 'unsigned':
    case 'signed': {
      const rows = register.filter((t) =>
        topic === 'expired'
          ? t.days < 0
          : topic === 'expiring'
            ? days === 90
              ? expiring(t)
              : t.days >= 0 && t.days <= days
            : t.stage === (topic === 'signed' ? 'Signed' : 'Awaiting signature'),
      );
      const title = {
        expiring: 'Leases ending in the next ' + days + ' days',
        expired: 'Expired leases',
        signed: 'Latest agreements with signed copies',
        unsigned: 'Agreements awaiting signature',
      }[topic];
      return {
        ...leaseLink,
        text:
          title +
          ': ' +
          rows.length +
          '.' +
          list(rows.map((t) => t.name + ' · Unit ' + t.unit + ' · ' + t.end)),
      };
    }
    case 'prepare':
      return {
        ...leaseLink,
        text: 'Choose a tenant in the lease register. Enter the landlord and approved terms, check the preview and save. Download the agreement PDF for signatures, then upload the signed copy to that version. For a renewal, update the tenant dates first and choose New version.',
      };
    case 'vacancy':
    case 'occupancy': {
      const available = c.units.filter((u) => u.status === 'Available');
      const letCount = c.units.filter((u) => u.status !== 'Non-lettable').length;
      const occupied = c.units.filter((u) => u.status === 'Occupied').length;
      return {
        href: '/properties',
        label: 'View units',
        text:
          occupied +
          ' of ' +
          letCount +
          ' lettable units occupied' +
          (letCount ? ' (' + Math.round((1000 * occupied) / letCount) / 10 + '%)' : '') +
          '. ' +
          available.length +
          ' available.' +
          list(
            available.map(
              (u) => 'Unit ' + u.name + ' · ' + u.type + ' · ' + usd(Number(u.rent)) + '/month',
            ),
          ),
      };
    }
    case 'arrears':
    case 'outstanding': {
      const rows = c.balances
        .filter((r) => topic === 'outstanding' || r.due < today)
        .sort((a, b) => a.due.localeCompare(b.due));
      return {
        href: '/invoices',
        label: 'View invoices',
        text:
          (topic === 'arrears' ? 'Overdue today' : 'Outstanding across all dates') +
          ': ' +
          usd(rows.reduce((s, r) => s + r.balance, 0)) +
          ' across ' +
          rows.length +
          ' invoices.' +
          list(rows.map((r) => r.tenant + ' · ' + usd(r.balance) + ' · due ' + r.due)),
      };
    }
    case 'expenses': {
      const totals = new Map<string, number>();
      for (const r of c.costs)
        totals.set(String(r.category), (totals.get(String(r.category)) || 0) + Number(r.amount));
      return {
        href: '/expenses',
        label: 'View expenses',
        text:
          'Expenses for ' +
          period +
          ': ' +
          usd(c.expenses) +
          '.' +
          list([...totals].sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' · ' + usd(v))),
      };
    }
    case 'payments':
      return {
        href: '/payments',
        label: 'View payments',
        text:
          'Received ' +
          usd(c.income) +
          ' from ' +
          c.payments.length +
          ' posted payments in ' +
          period +
          '.',
      };
    case 'net':
      return {
        href: '/reports',
        label: 'Open statement',
        text:
          'Net owner income for ' +
          period +
          ': ' +
          usd(c.net) +
          ' after expenses and the management fee.',
      };
    case 'maintenance': {
      const rows = c.jobs.filter((j) => j.status !== 'Resolved');
      return {
        href: '/maintenance',
        label: 'Open maintenance',
        text:
          'Open maintenance requests: ' +
          rows.length +
          '.' +
          list(
            rows.map(
              (j) =>
                'Unit ' +
                c.units.find((u) => u.id === j.unit_id)?.name +
                ' · ' +
                j.title +
                ' · ' +
                j.priority,
            ),
          ),
      };
    }
    case 'vouchers': {
      const rows = c.vouchers.filter((v) => v.status === 'Pending');
      return {
        href: '/vouchers',
        label: 'View vouchers',
        text:
          'Awaiting approval across all dates: ' +
          rows.length +
          ' vouchers totaling ' +
          usd(rows.reduce((s, v) => s + Number(v.amount), 0)) +
          '.' +
          list(rows.map((v) => v.id + ' · ' + v.payee + ' · ' + usd(Number(v.amount)))),
      };
    }
    case 'exports':
      return {
        text: 'Open the section you want, apply any filters, then choose CSV, XLSX or PDF. For one payment voucher, use the download controls on its row.',
      };
    default:
      return {
        text:
          (topic === 'help' ? 'I’m Shamim.' : 'I couldn’t match that to a workspace question.') +
          ' I can check lease dates, vacant units, outstanding invoices, receipts and repairs for this property. Try “Which leases expire in 30 days?”',
      };
  }
}
