'use client';
import { useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import './lease-agreements.css';
type Row = { id: string; [key: string]: string | number };
function fileData(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error('File could not be opened.'));
    reader.readAsDataURL(file);
  });
}
function Agreement({ lease }: { lease: Row }) {
  const d = JSON.parse(String(lease.details));
  return (
    <article className="lease-paper">
      <small>
        {d.manager} / {lease.id.toUpperCase()}
      </small>
      <h1>Lease agreement</h1>
      <dl>
        {Object.entries({
          Landlord: d.landlord,
          Tenant: d.tenant,
          Premises: d.property + ' / ' + d.unit,
          Address: d.address,
          Term: d.start + ' to ' + d.end,
          'Monthly rent': d.currency + ' ' + (d.rent / 100).toFixed(2),
        }).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{String(v)}</dd>
          </div>
        ))}
      </dl>
      <p>{lease.terms}</p>
      <div className="lease-lines">
        <div>Tenant signature and date</div>
        <div>Landlord or authorized representative and date</div>
      </div>
    </article>
  );
}
export default function LeaseAgreements({
  org,
  tenants,
  leases,
  copies,
  command,
  busy,
}: {
  org: string;
  tenants: Row[];
  leases: Row[];
  copies: Row[];
  command: (v: Record<string, unknown>) => Promise<boolean>;
  busy: boolean;
}) {
  const [selected, select] = useState(() =>
    typeof window === 'undefined' ? '' : new URLSearchParams(location.search).get('tenant') || '',
  );
  const [draft, setDraft] = useState('');
  const [paper, setPaper] = useState<Row | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const tenant = tenants.find((t) => t.id === selected) || tenants[0];
  if (!tenant) return <p>Add a tenant and lease dates to this property first.</p>;
  const records = leases.filter((l) => l.tenant_id === tenant.id);
  async function download(id: string) {
    setError('');
    setWorking(true);
    try {
      const r = await fetch('/api/workspace?lease=' + encodeURIComponent(id), {
        headers: { 'x-organization-id': org },
        cache: 'no-store',
      });
      if (!r.ok) throw Error('Unable to retrieve the signed copy.');
      const { file } = await r.json();
      const link = document.createElement('a');
      link.href = file;
      link.download =
        'signed-lease-' + id + '.' + file.slice(file.indexOf('/') + 1, file.indexOf(';'));
      link.click();
    } catch {
      setError('Could not retrieve the signed copy.');
    } finally {
      setWorking(false);
    }
  }
  return (
    <section className="panel statement lease-panel">
      <label className="field">
        Tenant and term
        <select
          value={tenant.id}
          disabled={working || busy}
          onChange={(e) => {
            select(e.target.value);
            setError('');
            setPaper(null);
            setDraft('');
          }}
        >
          {tenants.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} · {t.start} – {t.end}
            </option>
          ))}
        </select>
      </label>
      <form
        key={tenant.id}
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          if (
            await command({
              action: 'lease',
              tenant_id: tenant.id,
              ...Object.fromEntries(new FormData(form)),
            })
          ) {
            form.reset();
            setDraft('');
          }
        }}
      >
        <h2>Prepare an agreement</h2>
        <p>
          Paste your approved terms. The printout includes the property, unit, rent, lease dates and
          signature lines. Each saved version keeps its original details.
        </p>
        <label className="field">
          Landlord name
          <input required name="landlord" maxLength={250} />
        </label>
        <label className="field">
          Agreement terms
          <textarea
            rows={7}
            name="terms"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            required
            maxLength={30000}
          />
        </label>
        {records.length > 0 && (
          <button
            className="text-button"
            type="button"
            disabled={busy || working}
            onClick={() => {
              if (!draft || confirm('Replace the draft with the last saved terms?'))
                setDraft(String(records[0].terms));
            }}
          >
            Reuse last terms
          </button>
        )}
        <button className="button dark" disabled={busy || working}>
          Save agreement
        </button>
      </form>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <h2>Agreement history</h2>
      {!records.length && <p>No saved agreements for this tenant.</p>}
      {records.map((l) => {
        const signed = copies.filter((c) => c.lease_id === l.id);
        return (
          <details key={l.id} className="lease-entry" open={l.id === records[0].id}>
            <summary>
              {signed.length ? 'Signed copy on file' : 'Awaiting signature'} · {l.created} UTC ·{' '}
              {l.id.slice(0, 8)}
            </summary>
            <Agreement lease={l} />
            <button
              className="button dark"
              onClick={() => {
                flushSync(() => setPaper(l));
                window.print();
                setPaper(null);
              }}
            >
              Print agreement
            </button>
            <label className="field">
              Upload signed copy or page (PDF, JPEG, PNG or WebP, up to 2.7 MB per file)
              <input
                type="file"
                disabled={busy || working}
                accept="application/pdf,image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setError('');
                  setWorking(true);
                  try {
                    if (file.size > 2800000)
                      throw Error('Choose a smaller PDF or upload one page at a time.');
                    if (
                      !(await command({
                        action: 'signed-lease',
                        lease_id: l.id,
                        file: await fileData(file),
                      }))
                    )
                      throw Error('Upload failed. Check the selected file.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Upload failed.');
                  } finally {
                    setWorking(false);
                  }
                }}
              />
            </label>
            {signed.map((c, i) => (
              <button
                key={c.id}
                disabled={working}
                className="text-button"
                onClick={() => download(c.id)}
              >
                Download signed copy {i + 1} · {c.created} UTC · {c.uploaded_by}
              </button>
            ))}
          </details>
        );
      })}
      {paper &&
        createPortal(
          <div className="lease-print">
            <Agreement lease={paper} />
          </div>,
          document.body,
        )}
    </section>
  );
}
