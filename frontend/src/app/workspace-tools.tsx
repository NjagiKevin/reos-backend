'use client';
import { useEffect, useRef, useState, useId } from 'react';
import {
  Bell,
  Search,
  Plus,
  X,
  ArrowUpRight,
  Building2,
  Wrench,
  Wallet,
  Users,
  Receipt,
  FileText,
  Landmark,
  UserRoundPlus,
  ChevronRight,
  ClipboardCheck,
  Banknote,
  DoorOpen,
  CalendarClock,
  BriefcaseBusiness,
} from 'lucide-react';
import Link from 'next/link';
import Architecture from './architecture';

type Row = { id: string; [key: string]: string | number };
type Data = Record<string, Row[]>;
export function City({ variant = 0 }: { variant?: number }) {
  const id = useId().replaceAll(':', '');
  const colors = [
    ['#8BC1B3', '#ffcf8d'],
    ['#9ab6ca', '#ffd4ba'],
    ['#accfaa', '#f6d993'],
  ][variant % 3];
  return (
    <svg
      className="city-art"
      aria-hidden="true"
      viewBox="0 0 600 180"
      preserveAspectRatio="xMaxYMax slice"
    >
      <defs>
        <linearGradient id={id + 'sky'} x2="0" y2="1">
          <stop stopColor={colors[0]} />
          <stop offset="1" stopColor={colors[1]} />
        </linearGradient>
        <linearGradient id={id + 'glass'} x2=".1" y2="1">
          <stop stopColor="#447577" />
          <stop offset="1" stopColor="#173f42" />
        </linearGradient>
      </defs>
      <rect width="600" height="180" fill={'url(#' + id + 'sky)'} />
      <circle cx={322 + (variant % 3) * 28} cy="86" r="56" fill="#fff1bc" />
      <g opacity=".5" fill="#fff5d6">
        <path d="M187 70q30-12 52-9t37 0q17-13 42 5l20 4Z" />
        <path d="M457 33q24-11 36-4q17-8 51 4Z" />
      </g>
      <path d="M0 94Q90 46 196 94T371 82T600 88V180H0" fill="#749f94" opacity=".55" />
      {Array.from({ length: 32 }, (_, i) => (
        <rect
          key={i}
          x={i * 20}
          y={91 + ((i * 23) % 37)}
          width="19"
          height="100"
          fill={i % 2 ? '#6a9388' : '#527f7b'}
        />
      ))}
      <g fill="none" stroke="#285553" strokeWidth="2" strokeLinecap="round">
        <path d="M239 43q6-2 11 5q2-7 10-7M274 29q5 0 7 4q3-6 9-6M205 50q4-2 9 3q3-5 7-5" />
      </g>
      {[
        [93, 89, 74],
        [176, 65, 64],
        [252, 106, 68],
        [373, 52, 79],
        [465, 20, 88],
        [551, 71, 79],
        [326, 113, 77],
        [426, 100, 84],
      ].map(([x, y, w], i) => {
        const top = y + (((variant % 3) * (i + 1) * 13) % 38);
        return (
          <g key={x} transform={`translate(${x} ${top})`}>
            <path d={`M0 0L${w} 5v180H0Z`} fill={'url(#' + id + 'glass)'} />
            <path d="M0 0l-22 9v180H0" fill="#255451" />
            <path d={`M-23 8L0 -3l${w + 2} 5v5L0 2l-23 10Z`} fill="#f6e2bb" />
            {Array.from({ length: Math.ceil((180 - top) / 19) }, (_, n) => (
              <g key={n} transform={`translate(0 ${n * 19 + 6})`}>
                {Array.from({ length: 5 }, (_, j) => (
                  <rect
                    key={j}
                    x={5 + (j * (w - 9)) / 5}
                    y={j * 0.8}
                    width={(w - 18) / 5}
                    height="13"
                    fill={
                      (j * 7 + n * 3 + i) % 9 < 2 ? '#ffcc80' : (n + j) % 3 ? '#598882' : '#9fbbb0'
                    }
                  />
                ))}
                <path
                  d={`M-22 16L0 12l${w} 3v4L0 16l-22 4Z`}
                  fill={i % 2 ? '#e6c299' : '#bcd0b9'}
                />
              </g>
            ))}
            <rect width="5" height="180" fill="#eed7ac" />
            <rect x={w * 0.62} y="3" height="180" width="5" fill="#d5915b" />
          </g>
        );
      })}
      {Array.from({ length: 38 }, (_, i) => (
        <circle
          key={i}
          cx={i * 17}
          cy={172 + ((i * 7) % 14)}
          r={9 + ((i * 31) % 23)}
          fill={['#2b6253', '#174941', '#47775c'][i % 3]}
        />
      ))}
      <path d="M0 176Q110 133 264 170T600 159V184H0Z" fill="#113e37" />
    </svg>
  );
}

const shortcuts = [
  ['payment', 'Record payment', Banknote],
  ['invoice', 'Create invoice', Receipt],
  ['tenant', 'Add tenant', UserRoundPlus],
  ['voucher', 'New voucher', ClipboardCheck],
  ['expense', 'Record expense', Wallet],
  ['maintenance', 'Request repair', Wrench],
  ['unit', 'Add unit', DoorOpen],
  ['property', 'Add property', Building2],
  ['supplier', 'Add supplier', BriefcaseBusiness],
  ['lead', 'New lead', Users],
] as const;
export function WorkspaceTools({
  data,
  property,
  open,
  alerts,
  writable,
  canWrite,
  initials,
  onCreate,
  onSelect,
}: {
  data: Data;
  property: string;
  open: boolean;
  alerts: { label: string; href: string; count: number }[];
  writable: boolean;
  canWrite: (action: string) => boolean;
  initials: string;
  onCreate: (name: string) => void;
  onSelect: (r: Row, kind: string) => void;
}) {
  const [panel, setPanel] = useState(''),
    [query, setQuery] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const hide = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setPanel('');
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPanel('');
      if (!open && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPanel('search');
      }
    };
    document.addEventListener('pointerdown', hide);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', hide);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  const toggle = (key: string) => {
    setQuery('');
    setPanel(panel === key ? '' : key);
  };
  const count = alerts.reduce((s, a) => s + a.count, 0);
  const types = [
    ['properties', 'Property', 'name'],
    ['tenants', 'Tenant', 'name'],
    ['units', 'Unit', 'name'],
    ['invoices', 'Invoice', 'id'],
    ['suppliers', 'Supplier', 'name'],
    ['maintenance', 'Repair', 'title'],
    ['vouchers', 'Voucher', 'payee'],
    ['leads', 'Lead', 'name'],
  ];
  const results =
    panel === 'search' && query.trim()
      ? types
          .flatMap(([key, kind, name]) =>
            data[key]
              .filter((row) =>
                Object.values(row).join(' ').toLowerCase().includes(query.trim().toLowerCase()),
              )
              .map((row) => ({ kind, row, label: String(row[name]) })),
          )
          .slice(0, 12)
      : [];
  return (
    <div className="workspace-tools" ref={box}>
      <button
        className="tool-search"
        aria-label="Search workspace"
        onClick={() => toggle('search')}
      >
        <Search size={17} />
        <span>Search workspace</span>
        <kbd>Ctrl K</kbd>
      </button>
      {writable && (
        <button className="tool-create" aria-label="Quick create" onClick={() => toggle('new')}>
          <Plus size={17} />
          <span>Quick create</span>
        </button>
      )}
      <button
        className="tool-alert"
        aria-label={'Notifications, ' + count + ' items'}
        onClick={() => toggle('alerts')}
      >
        <Bell size={19} />
        {count > 0 && <b>{count}</b>}
      </button>
      <Link className="tool-avatar" aria-label="Your settings" href="/settings">
        {initials}
      </Link>
      {panel && (
        <div className={'tool-pop ' + panel + '-pop'}>
          <div className="pop-title">
            <strong>
              {panel === 'new'
                ? 'Quick create'
                : panel === 'search'
                  ? 'Find a record'
                  : 'Needs attention'}
            </strong>
            <button aria-label="Close panel" onClick={() => setPanel('')}>
              <X size={18} />
            </button>
          </div>
          {panel === 'search' && (
            <>
              <input
                autoFocus
                placeholder="Search names, units, references…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {results.map(({ kind, row, label }) => (
                <button
                  key={kind + row.id}
                  onClick={() => {
                    setPanel('');
                    onSelect(row, kind);
                  }}
                >
                  <small>{kind}</small>
                  <span>{label}</span>
                  <ChevronRight size={15} />
                </button>
              ))}
              {!results.length && (
                <p>
                  {query
                    ? 'No matching records.'
                    : 'Search across properties in this organization.'}
                </p>
              )}
            </>
          )}
          {panel === 'new' && (
            <div className="create-grid">
              {shortcuts
                .filter(
                  ([key]) => canWrite(key) && (property || ['property', 'lead'].includes(key)),
                )
                .map(([key, label, Icon]) => (
                  <button
                    key={key}
                    onClick={() => {
                      setPanel('');
                      onCreate(key);
                    }}
                  >
                    <Icon size={19} />
                    {label}
                  </button>
                ))}
            </div>
          )}
          {panel === 'alerts' &&
            alerts.map((a) => (
              <Link key={a.label} href={a.href} onClick={() => setPanel('')}>
                <b>{a.count}</b>
                {a.label}
                <ArrowUpRight size={15} />
              </Link>
            ))}
        </div>
      )}
    </div>
  );
}

export function UnitMap({
  units,
  tenants,
  select,
}: {
  units: Row[];
  tenants: Row[];
  select: (r: Row) => void;
}) {
  const [filter, setFilter] = useState('All');
  const shown = units.filter((r) => filter === 'All' || r.status === filter);
  const taken = units.filter((u) => u.status === 'Occupied').length;
  return (
    <section className="panel unit-plan">
      <div className="panel-head">
        <div>
          <h2>Unit availability</h2>
          <p>
            {taken} occupied · {units.length} total units
          </p>
        </div>
        <Link className="jump-link" href="/properties" aria-label="Manage property units">
          <ArrowUpRight size={18} />
        </Link>
      </div>
      <div className="map-legend">
        {['All', 'Occupied', 'Available', 'Non-lettable'].map((s) => (
          <button key={s} data-state={s} aria-pressed={filter === s} onClick={() => setFilter(s)}>
            {s}
          </button>
        ))}
      </div>
      <div className="unit-tiles">
        {shown.map((u) => {
          const t = tenants.find((t) => t.unit_id === u.id);
          return (
            <button
              key={u.id}
              title={String(t?.name || u.status)}
              onClick={() => select({ ...u, tenant: t?.name || '—' })}
              data-state={u.status}
              aria-label={'Unit ' + u.name + ' · ' + (t?.name || u.status)}
            >
              {u.name}
            </button>
          );
        })}
      </div>
      {!shown.length && (
        <p className="blank-note">
          {units.length ? 'No matching units.' : 'Add your first unit to start tracking occupancy.'}
        </p>
      )}
      <div className="map-caption">
        <DoorOpen size={16} />
        {units.filter((u) => u.status === 'Available').length} ready to lease
        <Link href="/tenants">
          Leases <ChevronRight size={14} />
        </Link>
      </div>
    </section>
  );
}

export function Setup({
  data,
  create,
  starting,
  property,
}: {
  data: Data;
  create: (s: string) => void;
  starting: boolean;
  property: Row;
}) {
  const steps = [
    ['property', 'Add property', Landmark, 'properties'],
    ['unit', 'Add units', DoorOpen, 'units'],
    ['tenant', 'Add a lease', Users, 'tenants'],
    ['invoice', 'Bill rent', Receipt, 'invoices'],
    ['payment', 'Record rent', Banknote, 'payments'],
  ] as const;
  const count = steps.filter((s) => data[s[3]].length).length;
  if (starting)
    return (
      <section className="lanai-start">
        <div className="start-story">
          <span className="start-kicker">GETTING STARTED</span>
          <h2>{property.id ? property.name : 'Welcome to Lanai'}</h2>
          <p>
            {property.id
              ? 'Add your units and monthly rents to build an availability map and start invoicing residents.'
              : 'Start with the name and address of a property you manage. You can add more buildings at any time.'}
          </p>
          <Architecture />
        </div>
        <div className="start-list">
          <div>
            <b>Set up your portfolio</b>
            <span>{count} / 5 complete</span>
          </div>
          <progress value={count} max={5} />
          {steps.map(([key, label, Icon, table], i) => (
            <button key={key} disabled={i !== count} onClick={() => create(key)}>
              <Icon size={22} />
              <span>
                <b>{i < count ? 'Property added' : label}</b>
                <small>
                  {
                    [
                      String(property.id ? property.name : 'Name, address and management fee'),
                      'Unit numbers, types and rents',
                      'Resident details and lease dates',
                      'Set a due date and issue an invoice',
                      'Apply a receipt to the balance',
                    ][i]
                  }
                </small>
              </span>
              {i < count ? 'Done' : <ChevronRight size={17} />}
            </button>
          ))}
        </div>
      </section>
    );
  return (
    <section className="setup-steps">
      <div>
        <CalendarClock size={19} />
        Workspace setup · {count} of 5 complete
      </div>
      {steps.map(([action, label, Icon, table], i) => (
        <button
          key={table}
          disabled={!!data[table].length || !!(i && !data[steps[i - 1][3]].length)}
          onClick={() => create(action)}
        >
          <Icon size={18} />
          {label}
          <b>{data[table].length ? '✓' : i + 1}</b>
        </button>
      ))}
    </section>
  );
}
const cash = (value: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value / 100);
export function LedgerHighlights({
  costs,
  payments,
  invoices,
  tenants,
  select,
  period,
}: {
  costs: Row[];
  payments: Row[];
  invoices: Row[];
  tenants: Row[];
  select: (r: Row, kind: string) => void;
  period: string;
}) {
  const totals = new Map<string, number>();
  for (const r of costs)
    totals.set(String(r.category), (totals.get(String(r.category)) || 0) + Number(r.amount));
  const list = [...totals.entries()].sort((a, b) => b[1] - a[1]);
  const total = list.reduce((s, r) => s + r[1], 0);
  const groups =
    list.length > 5
      ? [
          ...list.slice(0, 4),
          ['Other categories', list.slice(4).reduce((s, r) => s + r[1], 0)] as [string, number],
        ]
      : list;
  const colors = ['#0f786a', '#e89c4f', '#8c82d0', '#6fabc5', '#d27b70'];
  return (
    <div className="ledger-highlights">
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Recent receipts</h2>
            <p>{period}</p>
          </div>
          <Link className="jump-link" aria-label="Open payments" href="/payments">
            <ArrowUpRight size={18} />
          </Link>
        </div>
        {[...payments]
          .reverse()
          .sort((a, b) => String(b.date).localeCompare(String(a.date)))
          .slice(0, 5)
          .map((p) => {
            const invoice = invoices.find((i) => i.id === p.invoice_id);
            const name = String(
              tenants.find((t) => t.id === invoice?.tenant_id)?.name || 'Resident',
            );
            return (
              <button className="receipt-line" key={p.id} onClick={() => select(p, 'Payment')}>
                <b>{name.charAt(0)}</b>
                <span>
                  {name}
                  <small>
                    {p.date} / {p.method}
                  </small>
                </span>
                <strong>+{cash(Number(p.amount))}</strong>
              </button>
            );
          })}
        {!payments.length && <p className="blank-note">No rent received in this period.</p>}
      </section>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Expense breakdown</h2>
            <p>
              {cash(total)} spent in {period}
            </p>
          </div>
          <Link href="/expenses" aria-label="Open expenses" className="jump-link">
            <ArrowUpRight size={18} />
          </Link>
        </div>
        {total > 0 ? (
          <>
            <div className="cost-ribbon">
              {groups.map(([key, amount], i) => (
                <div
                  key={i}
                  title={key + ' ' + cash(amount)}
                  style={{ flex: amount, background: colors[i] }}
                />
              ))}
            </div>
            {groups.map(([key, amount], i) => (
              <div className="cost-line" key={i}>
                <i style={{ background: colors[i] }} />
                {key}
                <small>{Math.round((amount / total) * 100)}%</small>
                <b>{cash(amount)}</b>
              </div>
            ))}
          </>
        ) : (
          <p className="blank-note">No expenses recorded in this period.</p>
        )}
      </section>
    </div>
  );
}
