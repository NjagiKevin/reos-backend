import { useState } from 'react';
import { choices, editable, financial, type Entity } from '../lib/revision-fields';
type Row = { id: string; [key: string]: string | number };
export type Revision = { entity: Entity; row: Row; reverse: boolean; switchLetting?: boolean };
const names: Record<Entity, string> = {
  properties: 'property',
  units: 'unit',
  tenants: 'tenant',
  leads: 'lead',
  maintenance: 'maintenance request',
  invoices: 'invoice',
  drafts: 'draft invoice',
  payments: 'payment',
  expenses: 'expense',
  vouchers: 'payment voucher',
  leases: 'lease terms',
};
const labels: Record<string, string> = {
  rent: 'Monthly rent (USD)',
  amount: 'Amount (USD)',
  expense_type: 'Expense type',
  due: 'Due date',
  start: 'Lease start',
  end: 'Lease end',
};
export default function RevisionDialog({
  revision,
  command,
  close,
  error,
  busy,
}: {
  revision: Revision;
  command: (p: Record<string, unknown>) => Promise<boolean>;
  close: () => void;
  error: string;
  busy: boolean;
}) {
  const { entity, row, reverse } = revision;
  const [status, setStatus] = useState(
    revision.switchLetting
      ? row.status === 'Available'
        ? 'Non-lettable'
        : 'Available'
      : String(row.status),
  );
  const keys = editable(entity, row);
  const title = (reverse ? 'Reverse ' : financial(entity) ? 'Correct ' : 'Edit ') + names[entity];
  return (
    <div className="modal-backdrop">
      <section className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <button className="close" aria-label="Close dialog" onClick={close}>
          ×
        </button>
        <h2>{title}</h2>
        <p>{row.name || row.reference || row.description || row.title || row.id}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const values = Object.fromEntries(new FormData(e.currentTarget));
            const original = Object.fromEntries(keys.map((k) => [k, row[k] ?? '']));
            command({
              action: 'revise',
              entity,
              id: row.id,
              reverse,
              reason: values.reason,
              values,
              original,
            });
          }}
        >
          {reverse ? (
            <p>
              Remove USD {(Number(row.amount) / 100).toFixed(2)} from balances and reports? The
              original record will remain in the audit history.
            </p>
          ) : (
            keys.map((k) => {
              if (entity === 'units' && k === 'status') {
                if (row.status === 'Occupied')
                  return (
                    <div key={k}>
                      <input type="hidden" name="status" value="Occupied" />
                      <p>Occupied units must stay lettable while a tenant is assigned.</p>
                    </div>
                  );
                return (
                  <div key={k}>
                    <label className="field">
                      Letting status
                      <select
                        name="status"
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                      >
                        <option value="Available">Lettable</option>
                        <option value="Non-lettable">Non-lettable</option>
                      </select>
                    </label>
                    {status === 'Non-lettable' ? (
                      <p>
                        Saving sets monthly rent to zero and excludes this unit from occupancy
                        calculations and tenant assignment.
                      </p>
                    ) : row.status === 'Non-lettable' ? (
                      <p>Enter the monthly rent to make this unit available for a tenant.</p>
                    ) : null}
                  </div>
                );
              }
              if (k === 'rent' && status === 'Non-lettable') return null;
              const monetary = k === 'amount' || k === 'rent';
              const value =
                k === 'rent' && !row.rent
                  ? ''
                  : monetary
                    ? Number(row[k]) / 100
                    : row[k] || (k === 'expense_type' ? 'Operating' : '');
              return (
                <label key={k} className="field">
                  {labels[k] || k[0].toUpperCase() + k.slice(1)}
                  {choices[k] ? (
                    <select name={k} defaultValue={value}>
                      {choices[k].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  ) : k === 'terms' ? (
                    <textarea name={k} required rows={12} maxLength={30000} defaultValue={value} />
                  ) : (
                    <input
                      name={k}
                      defaultValue={value}
                      required={k !== 'phone'}
                      type={
                        monetary
                          ? 'number'
                          : ['start', 'end', 'due', 'date'].includes(k)
                            ? 'date'
                            : k === 'email'
                              ? 'email'
                              : 'text'
                      }
                      min={monetary ? '0.01' : undefined}
                      step={monetary ? '0.01' : undefined}
                    />
                  )}
                </label>
              );
            })
          )}
          {financial(entity) && (
            <label className="field">
              Reason for {reverse ? 'reversal' : 'correction'}
              <input name="reason" required maxLength={250} />
            </label>
          )}
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <div className="form-actions">
            <button type="button" className="button" onClick={close}>
              Cancel
            </button>
            <button className="button dark" disabled={busy}>
              {reverse ? 'Confirm reversal' : 'Save changes'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
