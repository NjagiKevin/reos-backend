'use client';
import { useState } from 'react';
import { readFields, readPhoto, wordsAmount, type Fields, type Scan } from '../lib/receipt-ocr';
import './collections.css';

type Row = { id: string; [key: string]: string | number };
type Invoice = { id: string; tenant: string; unit: string; label: string };
const today = () => new Date().toISOString().slice(0, 10);
const chequeFields = {
  number: 'Cheque number',
  bank: 'Bank',
  branch: 'Branch',
  account: 'Drawer account number',
  date: 'Cheque date',
  drawer: 'Drawer',
  payee: 'Payee',
  amount: 'Cheque amount',
  words: 'Amount in words',
};
function Preview({ scan }: { scan: Scan }) {
  return (
    <div className="proof-preview">
      <a href={scan.data} download={scan.kind + '.' + scan.data.slice(11, scan.data.indexOf(';'))}>
        Download original {scan.kind.toLowerCase()}
      </a>
      <img src={scan.data} alt={scan.kind} />
      {['Cheque', 'Receipt'].includes(scan.kind) && (
        <>
          <strong>
            {scan.confidence == null
              ? 'No OCR result. Enter details manually.'
              : 'OCR confidence ' +
                scan.confidence +
                '%' +
                (scan.confidence < 80 ? ' · Low confidence. Check every field.' : '')}
          </strong>
          {scan.ocr && (
            <details open>
              <summary>Recognized text</summary>
              <pre>{scan.ocr}</pre>
            </details>
          )}
        </>
      )}
    </div>
  );
}

export function CollectionForm({ invoices }: { invoices: Invoice[] }) {
  const [fields, setFields] = useState<Fields>({ date: today(), method: 'Cash' });
  const [cheque, setCheque] = useState<Fields>({});
  const [files, setFiles] = useState<Record<string, Scan>>({});
  const [reading, setReading] = useState('');
  const [error, setError] = useState('');
  const [active, setActive] = useState('Receipt');
  const [checked, setChecked] = useState(false);
  const isCheque = fields.method === 'Cheque';
  const updated = (key: string, value: string, bank = false) => {
    setChecked(false);
    if (bank) setCheque({ ...cheque, [key]: value });
    else setFields({ ...fields, [key]: value });
  };
  const input = (key: string, label: string, type = 'text', bank = false, required = true) => (
    <label className="field" key={key}>
      {label}
      <input
        aria-label={label}
        name={bank ? undefined : key}
        type={type}
        value={(bank ? cheque : fields)[key] || ''}
        required={required}
        maxLength={160}
        min={type === 'number' ? '0.01' : undefined}
        step={type === 'number' ? '0.01' : undefined}
        max={type === 'date' && !bank ? today() : undefined}
        onChange={(e) => updated(key, e.target.value, bank)}
      />
    </label>
  );
  async function upload(kind: string, file: File) {
    setReading(kind);
    setError('');
    setChecked(false);
    try {
      const scan = await readPhoto(file, kind);
      const next = { ...files, [kind]: scan };
      if (Object.values(next).reduce((n, s) => n + s.data.length, 0) > 3900000)
        throw Error('Choose smaller images, up to 2.8 MB combined.');
      setFiles(next);
      setActive(kind);
      const parsed = readFields(scan.ocr, kind === 'Cheque');
      if (kind === 'Receipt') {
        const { tenant, unit, ...values } = parsed;
        const candidates = invoices.filter(
          (i) =>
            (tenant || unit) &&
            (!tenant || i.tenant.toLowerCase() === tenant.toLowerCase()) &&
            (!unit || i.unit.toLowerCase() === unit.toLowerCase()),
        );
        setFields((f) => ({
          ...f,
          ...Object.fromEntries(Object.entries(values).filter(([, v]) => v)),
          ...(candidates.length === 1 ? { invoice_id: candidates[0].id } : {}),
        }));
      } else if (kind === 'Cheque') {
        setCheque(parsed);
        setFields((f) => ({ ...f, amount: f.amount || parsed.amount, method: 'Cheque' }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open photo');
    } finally {
      setReading('');
    }
  }
  const scans = Object.values(files);
  const receipt = readFields(files.Receipt?.ocr || '', false);
  const invoice = invoices.find((i) => i.id === fields.invoice_id);
  const words = wordsAmount(cheque.words || '');
  const warnings = [
    receipt.tenant &&
      invoice &&
      receipt.tenant.toLowerCase() !== invoice.tenant.toLowerCase() &&
      'Tenant differs from the receipt.',
    receipt.unit &&
      invoice &&
      receipt.unit.toLowerCase() !== invoice.unit.toLowerCase() &&
      'Unit differs from the receipt.',
    receipt.amount &&
      Number(receipt.amount) !== Number(fields.amount) &&
      'Payment differs from the scanned receipt.',
    isCheque &&
      (!cheque.branch || !cheque.words) &&
      'Bank branch or amount in words missing. Check the original cheque.',
    isCheque && cheque.date > today() && 'Post-dated cheque. Wait until its date to deposit.',
    isCheque &&
      cheque.amount &&
      Number(fields.amount) !== Number(cheque.amount) &&
      'Cheque and receipt amounts must match.',
    isCheque &&
      cheque.words &&
      (words == null
        ? 'Check the amount in words manually.'
        : words !== Number(cheque.amount) && 'Amount in words differs from the figures.'),
  ].filter(Boolean);
  return (
    <div className="capture-grid">
      <section>
        <h3>Receipt book</h3>
        <p>
          Use the original book number or attach a photo. OCR runs on this device. Keep photos under
          2.8 MB combined.
        </p>
        {['Receipt', 'Cheque', 'Supporting document'].map((kind) => (
          <div key={kind} className="capture-row">
            <label>
              {kind} photo
              <input
                type="file"
                disabled={!!reading}
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void upload(kind, file);
                }}
              />
            </label>
            {files[kind] && (
              <>
                <button type="button" className="text-button" onClick={() => setActive(kind)}>
                  View
                </button>
                <button
                  type="button"
                  className="text-button"
                  disabled={!!reading}
                  onClick={() => {
                    const copy = { ...files };
                    delete copy[kind];
                    setFiles(copy);
                    setChecked(false);
                    setActive(Object.keys(copy)[0] || 'Receipt');
                  }}
                >
                  Remove
                </button>
              </>
            )}
          </div>
        ))}
        {!!reading && <p role="status">Reading {reading.toLowerCase()}…</p>}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {files[active] && <Preview scan={files[active]} />}
      </section>
      <section>
        <input type="hidden" name="documents" value={JSON.stringify(scans)} />
        {input('receipt', 'Receipt book number', 'text', false, !files.Receipt)}
        {(receipt.tenant || receipt.unit) && (
          <p>
            Scanned tenant / unit · {receipt.tenant} / {receipt.unit}
          </p>
        )}
        <label className="field">
          Outstanding invoice
          <select
            required
            name="invoice_id"
            value={fields.invoice_id || ''}
            onChange={(e) => updated('invoice_id', e.target.value)}
          >
            <option value="">
              {invoices.length ? 'Choose invoice' : 'No outstanding invoices'}
            </option>
            {invoices.map((i) => (
              <option key={i.id} value={i.id}>
                {i.label}
              </option>
            ))}
          </select>
        </label>
        {input('amount', 'Amount (USD)', 'number')}
        {input('date', 'Receipt date', 'date')}
        <label className="field">
          Payment method
          <select
            name="method"
            value={fields.method}
            onChange={(e) => updated('method', e.target.value)}
          >
            {['Cash', 'Bank transfer', 'Mobile money', 'Cheque'].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        {input('reference', 'Payment reference (optional)', 'text', false, false)}
        {isCheque && (
          <>
            <h3>Cheque details</h3>
            <p>Balance and income update only on clearance.</p>
            <input
              type="hidden"
              name="cheque"
              value={JSON.stringify({ branch: '', words: '', ...cheque })}
            />
            {Object.entries(chequeFields).map(([k, label]) =>
              input(
                k,
                label,
                k === 'date' ? 'date' : k === 'amount' ? 'number' : 'text',
                true,
                !['words', 'branch'].includes(k),
              ),
            )}
          </>
        )}
        {warnings.length > 0 && (
          <div className="error" role="alert">
            {warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>
        )}
        <label className="capture-check">
          <input
            type="checkbox"
            name="checked"
            value="yes"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            required
            disabled={!!reading}
          />{' '}
          I checked the original, invoice and amounts.
        </label>
      </section>
    </div>
  );
}

export function CollectionHistory({
  rows,
  org,
  canReview,
  command,
  busy,
}: {
  rows: Row[];
  org: string;
  canReview: boolean;
  command: (p: Record<string, unknown>) => Promise<boolean>;
  busy: boolean;
}) {
  const [scan, setScan] = useState<Scan | null>(null);
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState('');
  const [slip, setSlip] = useState<Scan | null>(null);
  const [date, setDate] = useState(today());
  const row = rows.find((r) => r.id === selected);
  async function open(r: Row, kind: string) {
    setError('');
    setScan(null);
    setProcessing(true);
    try {
      const res = await fetch('/api/workspace?' + new URLSearchParams({ proof: r.id, kind }), {
        headers: { 'x-organization-id': org },
        cache: 'no-store',
      });
      if (!res.ok) throw Error('Document unavailable');
      setScan({ ...(await res.json()), kind });
    } catch {
      setError('Could not load this document.');
    } finally {
      setProcessing(false);
    }
  }
  if (!rows.length) return null;
  const details = row?.cheque ? JSON.parse(String(row.cheque)) : null;
  const pending = rows.filter((r) => ['Received', 'Deposited'].includes(String(r.status)));
  return (
    <section className="panel collection-history">
      <h2>Receipt book & cheques</h2>
      <p>
        All dates · {pending.length} awaiting clearance · USD{' '}
        {(pending.reduce((n, r) => n + Number(r.amount), 0) / 100).toFixed(2)} pending
      </p>
      <label className="field">
        Find a receipt or cheque
        <input
          type="search"
          placeholder="Book number, cheque, invoice or reference"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </label>
      <div className="collection-list">
        {rows
          .filter((r) =>
            [
              r.receipt,
              r.invoice_id,
              r.reference,
              r.cheque ? JSON.parse(String(r.cheque)).number : '',
              r.status,
            ]
              .join(' ')
              .toLowerCase()
              .includes(filter.trim().toLowerCase()),
          )
          .map((r) => (
            <button
              type="button"
              className="capture-record"
              key={r.id}
              disabled={processing}
              onClick={() => {
                setSelected(r.id === selected ? '' : r.id);
                setScan(null);
                setSlip(null);
                setError('');
                setDate(today());
              }}
            >
              <strong>
                {r.receipt || 'Photo'} · {r.method}
              </strong>
              <span>
                {r.received} · {r.invoice_id}
              </span>
              <b>USD {(Number(r.amount) / 100).toFixed(2)}</b>
              <span>{r.status}</span>
            </button>
          ))}
      </div>
      {row && (
        <div className="capture-grid">
          <section>
            <h3>
              {row.receipt || 'Receipt photo'} · {row.status}
            </h3>
            <p>
              Received {row.received} / USD {(Number(row.amount) / 100).toFixed(2)} / {row.method}
            </p>
            <p>
              Reference {row.reference} · {row.invoice_id}
            </p>
            {details &&
              Object.entries(chequeFields).map(([k, label]) => (
                <div key={k} className="detail-row">
                  <span>{label}</span>
                  <strong>{details[k] || '—'}</strong>
                </div>
              ))}
            {row.deposited && <p>Deposited {row.deposited}</p>}
            {row.resolved && (
              <p>
                {row.status} {row.resolved}
              </p>
            )}
            {canReview && pending.includes(row) && (
              <>
                <label className="field">
                  Transaction date
                  <input
                    type="date"
                    max={today()}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </label>
                {row.status === 'Received' && (
                  <label className="field">
                    Deposit slip (optional)
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={processing}
                      onChange={async (e) => {
                        const picker = e.currentTarget;
                        const file = picker.files?.[0];
                        setSlip(null);
                        if (!file) return;
                        setProcessing(true);
                        setError('');
                        try {
                          setSlip(await readPhoto(file, 'Deposit slip'));
                        } catch {
                          setError('Use a JPEG, PNG or WebP under 2.7 MB');
                          picker.value = '';
                        } finally {
                          setProcessing(false);
                        }
                      }}
                    />
                  </label>
                )}
                {(row.status === 'Received' ? ['Deposited'] : ['Cleared', 'Bounced']).map(
                  (next) => (
                    <button
                      key={next}
                      disabled={busy || processing || !date}
                      className="button"
                      onClick={async () => {
                        if (
                          confirm('Mark this cheque ' + next.toLowerCase() + ' on ' + date + '?') &&
                          (await command({
                            action: 'cheque-status',
                            id: row.id,
                            date,
                            next,
                            document: slip || undefined,
                          }))
                        ) {
                          setSlip(null);
                          setScan(null);
                        }
                      }}
                    >
                      Mark {next.toLowerCase()}
                    </button>
                  ),
                )}
              </>
            )}
          </section>
          <section>
            {canReview && row.docs ? (
              String(row.docs)
                .split(',')
                .map((kind) => (
                  <button
                    key={kind}
                    className="button"
                    disabled={processing}
                    onClick={() => open(row, kind)}
                  >
                    View {kind.toLowerCase()}
                  </button>
                ))
            ) : (
              <p>{row.docs ? 'Images restricted to finance staff.' : 'No photos attached.'}</p>
            )}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            {processing && <p>Loading…</p>}
            {scan && <Preview scan={scan} />}
          </section>
        </div>
      )}
    </section>
  );
}
