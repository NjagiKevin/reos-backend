'use client';
import Link from 'next/link';
type Row = { id: string; [key: string]: string | number };
export default function BillingPanel({
  rule,
  admin,
  property,
  tenants,
  open,
  balance,
  busy,
  command,
  automatic,
}: {
  rule?: Row;
  admin: boolean;
  property: Row;
  tenants: Row[];
  open: Row[];
  balance: (row: Row) => number;
  busy: boolean;
  command: (request: Record<string, unknown>) => Promise<boolean>;
  automatic: number;
}) {
  const enabled = !!rule?.enabled;
  const today = new Date().toISOString().slice(0, 10);
  const reminders = open
    .filter((i) => String(i.due) <= new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10))
    .sort((a, b) => String(a.due).localeCompare(String(b.due)));
  const settings = { action: 'billing', property_id: property.id };
  return (
    <>
      <section className="panel monthly-plan">
        <div>
          <div className="eyebrow">MONTHLY RENT · {enabled ? 'ACTIVE' : 'PAUSED'}</div>
          <h2>{enabled ? 'Billing on day ' + rule?.day : 'Schedule recurring invoices'}</h2>
          <p>
            Each occupied unit with positive rent and a lease covering the due date is billed once
            per month. Existing invoices for that due month are skipped.
          </p>
          <p>
            {automatic} generated ·{' '}
            {rule?.last_run ? 'Last check ' + rule.last_run + ' UTC' : 'No billing checks yet'}
          </p>
        </div>
        {admin && (
          <form
            key={String(property.id) + String(rule?.day)}
            onSubmit={(e) => {
              e.preventDefault();
              const day = Number(new FormData(e.currentTarget).get('day'));
              if (
                confirm(
                  'Enable monthly rent on day ' +
                    day +
                    ' for ' +
                    property.name +
                    '? Eligible invoices already due this month will be created now.',
                )
              )
                command({ ...settings, enabled: true, day });
            }}
          >
            <label className="field">
              Monthly due day
              <input
                type="number"
                name="day"
                required
                min={1}
                max={28}
                defaultValue={Number(rule?.day || 1)}
              />
            </label>
            <div className="pv-actions">
              <button disabled={busy} className="button dark">
                {enabled ? 'Save schedule' : 'Enable billing'}
              </button>
              {enabled && (
                <>
                  <button
                    disabled={busy}
                    className="button"
                    type="button"
                    onClick={() => command({ action: 'bill-now', property_id: property.id })}
                  >
                    Check now
                  </button>
                  <button
                    disabled={busy}
                    className="text-button"
                    type="button"
                    onClick={() => command({ ...settings, day: rule?.day, enabled: false })}
                  >
                    Pause
                  </button>
                </>
              )}
            </div>
          </form>
        )}
      </section>
      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h2>Payment reminders</h2>
            <p>Overdue balances and invoices due within three days · All dates</p>
          </div>
          <Link className="text-button" href="/invoices">
            All invoices ↗
          </Link>
        </div>
        {reminders.length === 0 ? (
          <div className="chart-note">No reminders due.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Resident</th>
                  <th>Invoice</th>
                  <th>Due</th>
                  <th>Balance</th>
                  <th>Follow up</th>
                </tr>
              </thead>
              <tbody>
                {reminders.map((i) => {
                  const t = tenants.find((t) => t.id === i.tenant_id);
                  const amount = (balance(i) / 100).toLocaleString('en-US', {
                    style: 'currency',
                    currency: 'USD',
                  });
                  const body =
                    'Hello ' +
                    t?.name +
                    ',\n\nThe remaining balance on ' +
                    i.id +
                    ' for ' +
                    property.name +
                    ' is ' +
                    amount +
                    '. The due date is ' +
                    i.due +
                    '. Please let us know if you have already paid.\n\nThank you.';
                  return (
                    <tr key={i.id}>
                      <td>{t?.name}</td>
                      <td>{i.id}</td>
                      <td>
                        {i.due}
                        {String(i.due) < today ? ' · Overdue' : ''}
                      </td>
                      <td>{amount}</td>
                      <td>
                        {t?.email ? (
                          <a
                            className="text-button"
                            href={
                              'mailto:' +
                              encodeURIComponent(String(t.email)) +
                              '?subject=' +
                              encodeURIComponent('Rent reminder ' + i.id) +
                              '&body=' +
                              encodeURIComponent(body)
                            }
                          >
                            Draft email ↗
                          </a>
                        ) : (
                          'Email missing'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
