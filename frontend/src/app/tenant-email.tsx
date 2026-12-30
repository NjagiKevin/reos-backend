'use client';
import { Mail, Send, Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import './tenant-email.css';

type Row = { id: string; [key: string]: string | number };
type Actions = { busy: boolean; command: (payload: Record<string, unknown>) => Promise<boolean> };

export function SenderWarning({ mode }: { mode?: string | number }) {
  if (mode !== 'test-only' && mode !== 'unconfigured') return null;
  return (
    <div className="error" role="status">
      {mode === 'test-only'
        ? 'Test email only. Resend can only send to its account email. Verify a domain in Resend and update EMAIL_FROM to email tenants.'
        : 'Tenant email is unavailable. Configure the sending address and Resend key.'}
    </div>
  );
}
export function EmailSettings({
  busy,
  command,
  settings,
  organization,
}: Actions & { settings?: Row; organization: string }) {
  const [accent, setAccent] = useState(String(settings?.accent || '#11594b'));
  const [instructions, setInstructions] = useState(String(settings?.instructions || ''));
  return (
    <section className="panel statement tenant-mail">
      <h2>
        <Mail size={18} /> Tenant emails
      </h2>
      <p>
        Applies to all properties in {organization}. You can still send an individual invoice or
        receipt when automation is off.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void command({
            action: 'mail-settings',
            scheduled: f.has('scheduled'),
            receipts: f.has('receipts'),
            before_days: Number(f.get('before_days')),
            after_days: Number(f.get('after_days')),
            instructions,
            accent,
          });
        }}
      >
        <div>
          <label className="mail-check">
            <input type="checkbox" name="scheduled" defaultChecked={!!settings?.scheduled} /> Email
            scheduled rent invoices on their due date
          </label>
          <label className="mail-check">
            <input type="checkbox" name="receipts" defaultChecked={!!settings?.receipts} /> Send a
            receipt for each recorded payment
          </label>
          <div className="mail-days">
            <label>
              Days before due date
              <input
                type="number"
                min="0"
                max="30"
                required
                name="before_days"
                defaultValue={settings?.before_days || 0}
              />
            </label>
            <label>
              Days overdue
              <input
                type="number"
                min="0"
                max="30"
                required
                name="after_days"
                defaultValue={settings?.after_days || 0}
              />
            </label>
          </div>
          <p>
            Advance reminders create monthly rent invoices that many days early. Use 0 to turn off a
            reminder. Each reminder goes out once for unpaid balances, including existing invoices,
            on the selected day (UTC).
          </p>
          <label>
            Payment instructions
            <textarea
              placeholder="Bank, account number or mobile payment details"
              maxLength={500}
              rows={4}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </label>
          <label className="mail-check">
            <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} /> Brand
            colour
          </label>
          <button className="button dark" disabled={busy}>
            <Check size={16} /> Save email settings
          </button>
        </div>
        <aside>
          <small>EMAIL PREVIEW</small>
          <article>
            <header style={{ background: accent }}>
              {organization}
              <h3>Invoice</h3>
            </header>
            <div>
              <strong>Balance due</strong>
              <h3>USD 1,250.00</h3>
              <hr />
              <strong>Payment instructions</strong>
              <p>{instructions || 'Add instructions to show tenants how to pay.'}</p>
            </div>
          </article>
          <p>Sample invoice · The tenant receives a matching PDF.</p>
        </aside>
      </form>
    </section>
  );
}

export function Delivery({
  row,
  logs,
  tenant,
  busy,
  command,
  writable,
  receipt = false,
  draft = false,
}: Actions & {
  row: Row;
  logs: Row[];
  tenant?: Row;
  writable: boolean;
  receipt?: boolean;
  draft?: boolean;
}) {
  const history = logs.filter((l) =>
    receipt ? l.payment_id === row.id : l.invoice_id === row.id && !l.payment_id,
  );
  const last = history.find((l) => l.kind !== 'Reminder');
  const label = (last ? 'Resend ' : 'Send ') + (receipt ? 'receipt' : 'invoice');
  const email = String(tenant?.email || '');
  return (
    <div className="delivery">
      {history.length > 0 && (
        <details>
          <summary>
            <span data-state={last?.status}>{last?.status || 'History'}</span>
            {history.length > 1 ? ' · ' + history.length : ''}
          </summary>
          {history.map((l) => (
            <p key={l.id}>
              {l.kind} · {l.status}
              <br />
              {l.recipient}
              <br />
              {l.created} UTC
              {l.status === 'Failed' && (
                <>
                  <br />
                  {l.reason || 'No reason recorded. Check Resend logs before resending.'}
                </>
              )}
            </p>
          ))}
        </details>
      )}
      {!history.length && !draft && <small>Not sent</small>}
      {writable &&
        (email ? (
          <button
            className="text-button"
            disabled={busy || last?.status === 'Pending'}
            title={email}
            onClick={() => {
              if (window.confirm(label + ' ' + row.id + ' to ' + email + '?'))
                void command({ action: receipt ? 'send-receipt' : 'send-invoice', id: row.id });
            }}
          >
            <Send size={13} />
            {label}
          </button>
        ) : (
          <small>Email missing</small>
        ))}
      {writable && draft && (
        <button
          className="text-button"
          disabled={busy}
          onClick={() => {
            if (window.confirm('Discard draft ' + row.id + '?'))
              void command({ action: 'discard-draft', id: row.id });
          }}
        >
          <Trash2 size={13} />
          Discard
        </button>
      )}
    </div>
  );
}
