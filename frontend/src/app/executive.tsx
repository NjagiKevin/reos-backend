'use client';
import { useState } from 'react';
import { shift } from './period';
import Link from 'next/link';
type Row = { id: string; [key: string]: string | number };
const money = (n: number) =>
  (n / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const sum = (items: Row[]) => items.reduce((s, i) => s + Number(i.amount), 0);
const label = (date: string) =>
  new Date(date + '-01T00:00:00Z').toLocaleDateString('en-GB', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  });
export function CashTrend({
  payments,
  costs,
  end,
  rate,
}: {
  payments: Row[];
  costs: Row[];
  end: string;
  rate: number;
}) {
  const [span, setSpan] = useState(1),
    [index, setIndex] = useState(-1);
  const count =
    span === 1
      ? Math.ceil(
          new Date(shift(end, 1) + '-01T00:00:00Z').getTime() / 86400000 -
            new Date(end + '-01T00:00:00Z').getTime() / 86400000,
        )
      : span;
  const series = Array.from({ length: count }, (_, i) => {
    const date = span === 1 ? end + '-' + String(i + 1).padStart(2, '0') : shift(end, i + 1 - span);
    const income = sum(payments.filter((r) => String(r.date).startsWith(date)));
    const out = sum(costs.filter((r) => String(r.date).startsWith(date)));
    return { date, income, out, net: income - out - Math.round((income * rate) / 10000) };
  });
  const maximum = Math.max(1, ...series.flatMap((r) => [r.income, r.out]));
  const focus = series[index] || series[count - 1];
  const title = (date: string) => (span === 1 ? date.slice(-2) + ' ' + label(end) : label(date));
  const aggregate = span === 1 && index === -1;
  const readout = aggregate
    ? series.reduce(
        (s, r) => ({ income: s.income + r.income, out: s.out + r.out, net: s.net + r.net }),
        { income: 0, out: 0, net: 0 },
      )
    : focus;
  if (aggregate)
    readout.net = readout.income - readout.out - Math.round((readout.income * rate) / 10000);
  return (
    <section className="panel cash-trend">
      <div className="panel-head">
        <div>
          <h2>Cash flow</h2>
          <p>{span === 1 ? 'By day / ' + label(end) : 'Through ' + label(end)}</p>
        </div>
        <div className="span-tabs">
          {[1, 6, 12].map((n) => (
            <button
              aria-pressed={span === n}
              key={n}
              onClick={() => {
                setIndex(-1);
                setSpan(n);
              }}
            >
              {n}M
            </button>
          ))}
        </div>
      </div>
      <div className="trend-readout" aria-live="polite">
        <b>{aggregate ? label(end) : title(focus.date)}</b>
        <span>
          Rent <strong>{money(readout.income)}</strong>
        </span>
        <span>
          Costs <strong>{money(readout.out)}</strong>
        </span>
        <span>
          Net <strong>{money(readout.net)}</strong>
        </span>
      </div>
      <div className="trend-bars" data-daily={span === 1} onMouseLeave={() => setIndex(-1)}>
        {series.map((s, i) => (
          <button
            key={s.date}
            aria-label={title(s.date) + ' cash flow'}
            aria-pressed={!aggregate && focus === s}
            onMouseEnter={() => setIndex(i)}
            onFocus={() => setIndex(i)}
            onClick={() => setIndex(i)}
          >
            <i style={{ height: (100 * s.income) / maximum + '%' }} />
            <i style={{ height: (100 * s.out) / maximum + '%' }} />
            <small>
              {span === 1
                ? i === 0 || (i + 1) % 5 === 0
                  ? i + 1
                  : ''
                : span === 6
                  ? label(s.date).slice(0, 3)
                  : label(s.date)[0]}
            </small>
          </button>
        ))}
      </div>
      <div className="chart-note">
        Select a {span === 1 ? 'day' : 'month'} to inspect cash flow after fees.
      </div>
    </section>
  );
}
export function Portfolio({
  data,
  start,
  end,
  select,
  selected,
}: {
  data: Record<string, Row[]>;
  start: string;
  end: string;
  select: (id: string) => void;
  selected: string;
}) {
  const inRange = (d: unknown) => String(d).slice(0, 7) >= start && String(d).slice(0, 7) <= end;
  const properties = data.properties.map((p) => {
    const units = data.units.filter((u) => u.property_id === p.id);
    const tenants = new Set(
      data.tenants.filter((t) => units.some((u) => u.id === t.unit_id)).map((t) => t.id),
    );
    const invoices = data.invoices.filter((i) => tenants.has(String(i.tenant_id)));
    const due = invoices.filter((i) => inRange(i.due));
    const receipts = data.payments.filter((r) => invoices.some((i) => i.id === r.invoice_id));
    const income = sum(receipts.filter((r) => inRange(r.date)));
    const costs = sum(data.expenses.filter((e) => e.property_id === p.id && inRange(e.date)));
    const collected = sum(
      receipts.filter(
        (r) => String(r.date).slice(0, 7) <= end && due.some((i) => i.id === r.invoice_id),
      ),
    );
    return {
      p,
      income,
      costs,
      net: income - costs - Math.round((income * Number(p.fee)) / 10000),
      collected,
      billed: sum(due),
      occupied: units.filter((u) => u.status === 'Occupied').length,
      count: units.filter((u) => u.status !== 'Non-lettable').length,
    };
  });
  const total = properties.reduce(
    (a, r) => ({
      net: a.net + r.net,
      billed: a.billed + r.billed,
      collected: a.collected + r.collected,
    }),
    { net: 0, billed: 0, collected: 0 },
  );
  const pct = (n: number, d: number) => (d ? ((100 * n) / d).toFixed(1) + '%' : '—');
  return (
    <section className="panel table-panel portfolio-view">
      <div className="panel-head">
        <div>
          <h2>Portfolio performance</h2>
          <p>
            All properties · {label(start)} – {label(end)} · Occupancy today
          </p>
        </div>
        <Link className="text-button" href="/invoices">
          Review invoices ↗
        </Link>
      </div>
      <div className="portfolio-band">
        <div>
          Collection rate<b>{pct(total.collected, total.billed)}</b>
        </div>
        <div>
          Uncollected at period end<b>{money(total.billed - total.collected)}</b>
        </div>
        <div>
          Net owner income<b>{money(total.net)}</b>
        </div>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {['Property', 'Occupied', 'Collection', 'Receipts', 'Costs', 'Net income'].map(
                (t) => (
                  <th key={t}>{t}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {properties.map((r) => (
              <tr key={r.p.id} className={selected === r.p.id ? 'selected-property' : ''}>
                <td>
                  <button
                    className="text-button"
                    onClick={() => {
                      select(r.p.id);
                      window.scrollTo(0, 0);
                    }}
                  >
                    {r.p.name} ↗
                  </button>
                </td>
                <td>
                  {r.occupied} / {r.count}
                </td>
                <td>
                  {pct(r.collected, r.billed)}
                  <div className="collection-meter">
                    <i style={{ width: (r.billed ? r.collected / r.billed : 0) * 100 + '%' }} />
                  </div>
                </td>
                <td>{money(r.income)}</td>
                <td>{money(r.costs)}</td>
                <td>
                  <b>{money(r.net)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="chart-note">
        Collection rate uses invoices due in the selected period and payments on those invoices
        through period end. Receipts include all cash received in the period.
      </div>
    </section>
  );
}
