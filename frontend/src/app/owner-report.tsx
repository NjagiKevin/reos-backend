'use client';
import { LanaiMark } from './brand';
import { Download, Printer, ArrowDownLeft, FileText } from 'lucide-react';
import './owner-report.css';
type RecordRow = { id: string; [key: string]: string | number };
type Props = {
  property: RecordRow;
  month: string;
  start: string;
  period: string;
  income: number;
  expenses: number;
  fee: number;
  net: number;
  costs: RecordRow[];
  payments: RecordRow[];
  invoices: RecordRow[];
  tenants: RecordRow[];
  units: RecordRow[];
  onExport: () => void;
};
const usd = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n / 100);
const date = (s: string) =>
  new Date(`${s.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
export default function OwnerReport(p: Props) {
  const organizationName = String(p.property.organizationName || 'Property Management');
  const period = p.period;
  const now = new Date(),
    end = new Date(`${p.month}-01T00:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() + 1);
  end.setUTCDate(0);
  const provisional = p.month >= now.toISOString().slice(0, 7);
  const generated = now.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const ref = `ST-${p.start}-${p.month.replace('-', '')}-${p.property.id.slice(0, 6).toUpperCase()}`;
  const methods = Object.entries(
    p.payments.reduce<Record<string, number>>((acc, r) => {
      acc[String(r.method)] = (acc[String(r.method)] || 0) + Number(r.amount);
      return acc;
    }, {}),
  );
  const share = p.income > 0 ? Math.max(0, (p.net / p.income) * 100) : 0;
  const receiptName = (r: RecordRow) => {
    const invoice = p.invoices.find((i) => i.id === r.invoice_id);
    return String(p.tenants.find((t) => t.id === invoice?.tenant_id)?.name || '—');
  };
  const sectionHead = (number: string, title: string, sub: string) => (
    <div className="report-section-head">
      <span>{number}</span>
      <div>
        <h3>{title}</h3>
        <p>{sub}</p>
      </div>
    </div>
  );
  const masthead = (appendix = false) => (
    <div className="report-masthead">
      <div className="report-wordmark">
        <LanaiMark />
        <div>
          {organizationName}
          <small>PROPERTY MANAGEMENT</small>
        </div>
      </div>
      <div className="report-document-type">
        {appendix ? 'SUPPORTING SCHEDULE' : 'OWNER STATEMENT'}
        <small>{ref}</small>
      </div>
    </div>
  );
  return (
    <div className="report-studio">
      <div className="report-toolbar">
        <div>
          <FileText size={17} />
          <span>
            Owner statement <small> / {period}</small>
          </span>
        </div>
        <div>
          <button className="button" onClick={p.onExport}>
            <Download size={14} />
            Download CSV
          </button>
          <button className="button dark" onClick={() => window.print()}>
            <Printer size={14} />
            Print
          </button>
        </div>
      </div>
      <article className="report-sheet report-summary" aria-label="Owner statement summary">
        {masthead()}
        <div className="report-title-row">
          <div>
            <div className="report-kicker">PROPERTY PERFORMANCE</div>
            <h2>{String(p.property.name)}</h2>
            <p>{String(p.property.address).replaceAll('\u00c2', '')}</p>
          </div>
          <div className="report-period">
            <strong>{period}</strong>
            <span>{provisional ? 'Provisional statement' : 'Owner statement'}</span>
          </div>
        </div>
        <div className="report-metadata">
          <div>
            <span>REPORTING PERIOD</span>
            <strong>
              {date(p.start + '-01')} — {date(end.toISOString().slice(0, 10))}
            </strong>
          </div>
          <div>
            <span>PREPARED ON</span>
            <strong>{generated}</strong>
          </div>
          <div>
            <span>REPORTING CURRENCY</span>
            <strong>USD · US Dollar</strong>
          </div>
          <div>
            <span>ACCOUNTING BASIS</span>
            <strong>Cash receipts</strong>
          </div>
        </div>
        <div className="report-net">
          <div>
            <span>NET OWNER INCOME</span>
            <strong>{usd(p.net)}</strong>
            <p>After management fees and operating expenses</p>
          </div>
          <div className="report-net-note">
            <ArrowDownLeft size={24} />
            <span>
              {p.income > 0
                ? `${share.toFixed(1)}% of rental receipts`
                : 'No rental receipts recorded'}
              <small>{p.payments.length} receipts in this period</small>
            </span>
          </div>
        </div>
        <div className="report-figures">
          <div>
            <span>RENTAL INCOME</span>
            <strong>{usd(p.income)}</strong>
            <small>Total rent received</small>
          </div>
          <div>
            <span>MANAGEMENT FEE</span>
            <strong>{usd(p.fee)}</strong>
            <small>{Number(p.property.fee) / 100}% of rental income</small>
          </div>
          <div>
            <span>OPERATING EXPENSES</span>
            <strong>{usd(p.expenses)}</strong>
            <small>{p.costs.length} recorded expenses</small>
          </div>
        </div>
        {sectionHead('01', 'Financial summary', 'From rental receipts to net owner income.')}
        <table className="report-table financial-table">
          <thead>
            <tr>
              <th>DESCRIPTION</th>
              <th className="report-number">AMOUNT · USD</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                Gross rental income<small>Rent payments received during the period</small>
              </td>
              <td className="report-number">{usd(p.income)}</td>
            </tr>
            <tr>
              <td>
                Less: management fee{' '}
                <span className="report-inline-note">({Number(p.property.fee) / 100}%)</span>
              </td>
              <td className="report-number">({usd(p.fee)})</td>
            </tr>
            <tr className="report-subtotal">
              <td>Income after management fee</td>
              <td className="report-number">{usd(p.income - p.fee)}</td>
            </tr>
            <tr>
              <td>
                Less: operating expenses<small>Itemized in the expense schedule</small>
              </td>
              <td className="report-number">({usd(p.expenses)})</td>
            </tr>
            <tr className="report-total">
              <td>Net owner income</td>
              <td className="report-number">{usd(p.net)}</td>
            </tr>
          </tbody>
        </table>
        <div className="report-bottom-grid">
          <section>
            <h4>Collection breakdown</h4>
            {methods.length ? (
              methods.map(([method, value]) => (
                <div className="collection-line" key={method}>
                  <span>{method}</span>
                  <b>{usd(value)}</b>
                </div>
              ))
            ) : (
              <p>No receipts for this period.</p>
            )}
          </section>
          <section>
            <h4>About this statement</h4>
            <p>
              Receipts are allocated by payment date. The current management fee applies. Net owner
              income is a calculated balance. Confirm transfers separately.
            </p>
            {p.property.id === 'watifa' && (
              <span className="report-demo-label">DEMONSTRATION DATA</span>
            )}
          </section>
        </div>
        <div className="report-page-footer">
          <span>
            {organizationName} <i>/</i> {String(p.property.name)}
          </span>
          <span>
            {period} <i>·</i> Financial summary
          </span>
        </div>
      </article>
      <article className="report-sheet report-schedule" aria-label="Expense schedule">
        {masthead(true)}
        {sectionHead(
          '02',
          'Operating expense schedule',
          `${period} · Costs recorded against ${p.property.name}.`,
        )}
        <table className="report-table">
          <thead>
            <tr>
              <th>CATEGORY & DESCRIPTION</th>
              <th>DATE</th>
              <th className="report-number">AMOUNT · USD</th>
            </tr>
          </thead>
          <tbody>
            {[...p.costs]
              .sort((a, b) => String(a.date).localeCompare(String(b.date)))
              .map((e) => (
                <tr key={e.id}>
                  <td>
                    <strong>{String(e.category)}{e.expense_type && ' ? ' + e.expense_type}</strong>
                    <small>
                      {String(e.description)}
                      {e.voucher && ' / ' + e.payee + ' / ' + e.voucher}
                    </small>
                  </td>
                  <td>{date(String(e.date))}</td>
                  <td className="report-number">{usd(Number(e.amount))}</td>
                </tr>
              ))}
            {!p.costs.length && (
              <tr>
                <td colSpan={3} className="report-empty">
                  No operating expenses recorded for this period.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="report-total">
              <td colSpan={2}>Total operating expenses</td>
              <td className="report-number">{usd(p.expenses)}</td>
            </tr>
          </tfoot>
        </table>
        <div className="report-schedule-note">
          Amounts reflect recorded property expenses. Supporting receipts should be retained with
          the property’s accounting records.
        </div>
        <div className="report-page-footer">
          <span>{ref}</span>
          <span>
            {period} <i>·</i> Expense schedule
          </span>
        </div>
      </article>
      <article className="report-sheet report-schedule" aria-label="Rental receipt schedule">
        {masthead(true)}
        {sectionHead(
          '03',
          'Rental receipt schedule',
          `${p.payments.length} payments received · ${period}.`,
        )}
        <table className="report-table">
          <thead>
            <tr>
              <th>TENANT & REFERENCE</th>
              <th>RECEIVED</th>
              <th>METHOD</th>
              <th className="report-number">AMOUNT · USD</th>
            </tr>
          </thead>
          <tbody>
            {[...p.payments]
              .sort((a, b) => String(a.date).localeCompare(String(b.date)))
              .map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{receiptName(r)}</strong>
                    <small>
                      {String(r.reference)} · {String(r.invoice_id)}
                    </small>
                  </td>
                  <td>{date(String(r.date))}</td>
                  <td>{String(r.method)}</td>
                  <td className="report-number">{usd(Number(r.amount))}</td>
                </tr>
              ))}
            {!p.payments.length && (
              <tr>
                <td colSpan={4} className="report-empty">
                  No rent payments received in this period.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="report-total">
              <td colSpan={3}>Total rental receipts</td>
              <td className="report-number">{usd(p.income)}</td>
            </tr>
          </tfoot>
        </table>
        <div className="report-schedule-note">
          Payment methods describe how funds were received; they do not constitute bank
          reconciliation. Invoice references link these receipts to the workspace records.
        </div>
        <div className="report-signoff">
          <div>
            <span>PREPARED BY</span>
            <strong>{organizationName}</strong>
            <small>Generated through Lanai</small>
          </div>
          <div>
            <span>REVIEWED BY</span>
            <div className="signature-line" />
            <small>Name / signature / date</small>
          </div>
        </div>
        <div className="report-page-footer">
          <span>{ref}</span>
          <span>
            {period} <i>·</i> Receipt schedule
          </span>
        </div>
      </article>
    </div>
  );
}
