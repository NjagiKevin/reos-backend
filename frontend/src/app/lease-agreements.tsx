'use client';
import Link from 'next/link';
import {
  Search,
  FileSignature,
  CalendarClock,
  FileCheck2,
  Users,
  Plus,
  Download,
  Printer,
  Upload,
  ArrowLeft,
} from 'lucide-react';
import { leaseRegister, expiring, dueLabel, type Row } from '../lib/lease-register';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { createPortal, flushSync } from 'react-dom';
import './lease-agreements.css';

function fileData(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error('File could not be opened.'));
    reader.readAsDataURL(file);
  });
}
function facts(lease: Row): Record<string, string> {
  const d = JSON.parse(String(lease.details));
  return {
    Landlord: d.landlord,
    Tenant: d.tenant,
    Premises: d.property + ' / ' + d.unit,
    Address: d.address,
    Term: d.start + ' to ' + d.end,
    'Monthly rent': d.currency + ' ' + (d.rent / 100).toFixed(2),
  };
}
function friendly(date: unknown) {
  return new Date(String(date) + 'T00:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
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
        {Object.entries(facts(lease)).map(([k, v]) => (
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
  units,
  property,
  organization,
  registerExports,
  tenants,
  leases,
  edit,
  exportsFor,
  copies,
  command,
  busy,
}: {
  org: string;
  units: Row[];
  property: Row;
  organization: string;
  registerExports: (rows: Row[]) => React.ReactNode;
  tenants: Row[];
  leases: Row[];
  exportsFor: (rows: Row[]) => React.ReactNode;
  edit: (row: Row) => React.ReactNode;
  copies: Row[];
  command: (v: Record<string, unknown>) => Promise<boolean>;
  busy: boolean;
}) {
  const requested = useSearchParams().get('tenant') || '';
  const [selected, select] = useState(requested);
  useEffect(() => {
    setFilter('All tenants');
    search('');
    change(requested);
  }, [requested]);
  const [query, search] = useState('');
  const [filter, setFilter] = useState('All tenants');
  const [drafts, setDrafts] = useState<Record<string, { terms: string; landlord: string }>>({});
  const [editing, prepare] = useState('');
  const [version, choose] = useState('');
  const [paper, setPaper] = useState<Row | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const entries = leaseRegister(tenants, units, leases, copies, undefined, property);
  const groups = [
    { name: 'All tenants', icon: Users, rows: entries },
    {
      name: 'Awaiting signature',
      icon: FileSignature,
      rows: entries.filter((t) => t.stage === 'Awaiting signature'),
    },
    { name: 'Signed', icon: FileCheck2, rows: entries.filter((t) => t.stage === 'Signed') },
    { name: 'Ending in 90 days', icon: CalendarClock, rows: entries.filter(expiring) },
    { name: 'Expired', icon: CalendarClock, rows: entries.filter((t) => t.days < 0) },
  ];
  const visible = (groups.find((g) => g.name === filter)?.rows || entries).filter((t) =>
    (t.name + ' ' + t.unit).toLowerCase().includes(query.toLowerCase().trim()),
  );
  const tenant = visible.find((t) => t.id === selected) || visible[0];
  const records = leases.filter((l) => l.tenant_id === tenant?.id);
  const current = records.find((l) => l.id === version) || records[0];
  const signed = copies.filter((c) => c.lease_id === current?.id);
  const draft = drafts[tenant?.id] || { terms: '', landlord: '' };
  const composing = tenant && (!current || editing === tenant.id);
  function update(fields: Partial<typeof draft>) {
    setDrafts((old) => ({ ...old, [tenant.id]: { ...draft, ...fields } }));
  }
  function change(id: string) {
    select(id);
    choose('');
    prepare('');
    setError('');
  }
  const preview = tenant
    ? {
        id: 'DRAFT',
        terms: draft.terms || 'Your agreement terms will appear here.',
        details: JSON.stringify({
          manager: organization,
          landlord: draft.landlord || 'Landlord name',
          tenant: tenant.name,
          property: property.name,
          unit: tenant.unit,
          address: property.address,
          start: tenant.start,
          end: tenant.end,
          rent: tenant.rent,
          currency: property.currency || 'USD',
        }),
      }
    : null;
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
  if (!entries.length)
    return (
      <section className="panel lease-empty">
        <FileSignature size={32} />
        <h2>Start with a tenant</h2>
        <p>Assign a tenant to a unit and enter their lease dates to prepare an agreement.</p>
        <Link href="/tenants" className="button dark">
          Go to tenants
        </Link>
      </section>
    );
  return (
    <section className="lease-hub">
      <div className="lease-stats">
        {groups.map(({ name, rows, icon: Icon }) => (
          <button
            type="button"
            key={name}
            aria-pressed={filter === name}
            disabled={busy || working}
            onClick={() => {
              setFilter(name);
              search('');
              change('');
            }}
          >
            <Icon size={18} />
            <b>{rows.length}</b>
            <span>{name}</span>
          </button>
        ))}
      </div>
      <div className="lease-grid">
        <section className="panel lease-directory">
          <div className="lease-bar">
            <h2>Lease register</h2>
            {registerExports(visible)}
          </div>
          <label className="lease-search">
            <Search size={16} />
            <input
              type="search"
              value={query}
              placeholder="Find tenant or unit"
              aria-label="Find tenant or unit"
              disabled={busy || working}
              onChange={(e) => {
                search(e.target.value);
                change('');
              }}
            />
          </label>
          <div className="lease-list">
            {visible.map((t) => (
              <button
                key={t.id}
                disabled={busy || working}
                aria-pressed={tenant.id === t.id}
                onClick={() => change(t.id)}
              >
                <span>
                  <strong>{t.name}</strong>
                  <small>
                    Unit {t.unit} &middot; {friendly(t.end)}
                  </small>
                </span>
                <span className="lease-pill" data-stage={t.stage}>
                  {t.stage}
                </span>
              </button>
            ))}
          </div>
          {!visible.length && <p>No tenants match this view.</p>}
        </section>
        {!tenant ? (
          <section className="panel lease-empty">
            <h2>No matching leases</h2>
            <button
              className="button"
              onClick={() => {
                search('');
                setFilter('All tenants');
              }}
            >
              Show all tenants
            </button>
          </section>
        ) : (
          <section className="panel lease-file">
            <div className="lease-bar">
              <div>
                <small>
                  UNIT {tenant.unit} / {property.name}
                </small>
                <h2>{tenant.name}</h2>
              </div>
              {!composing && (
                <button
                  className="button dark"
                  disabled={busy || working}
                  onClick={() => {
                    prepare(tenant.id);
                    setError('');
                  }}
                >
                  <Plus size={15} />
                  {draft.terms || draft.landlord ? 'Resume draft' : 'New version'}
                </button>
              )}
              {composing && current && (
                <button className="text-button" onClick={() => prepare('')}>
                  <ArrowLeft size={14} /> Back to history
                </button>
              )}
            </div>
            <div className="lease-facts">
              <div>
                <small>Current term</small>
                <b>
                  {friendly(tenant.start)} to {friendly(tenant.end)}
                </b>
              </div>
              <div>
                <small>Monthly rent</small>
                <b>
                  {property.currency || 'USD'}{' '}
                  {(Number(tenant.rent) / 100).toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                  })}
                </b>
              </div>
              <div>
                <small>Expiry</small>
                <b data-soon={tenant.days <= 90}>{dueLabel(tenant.days)}</b>
              </div>
            </div>
            {tenant.stage === 'Details changed' && (
              <p className="lease-warning">
                Current tenant or unit details differ from the latest agreement. Prepare a new
                version to use the current details.
              </p>
            )}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            {composing ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await command({ action: 'lease', tenant_id: tenant.id, ...draft })) {
                    update({ landlord: '', terms: '' });
                    setFilter('All tenants');
                    select(tenant.id);
                    prepare('');
                    choose('');
                  }
                }}
              >
                <div className="lease-bar">
                  <h3>{current ? 'New version' : 'Prepare agreement'}</h3>
                  {current && (
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        if (!draft.terms || confirm('Replace the draft with the selected version?'))
                          update({
                            terms: String(current.terms),
                            landlord: JSON.parse(String(current.details)).landlord,
                          });
                      }}
                    >
                      Reuse selected version
                    </button>
                  )}
                </div>
                <label className="field">
                  Landlord name
                  <input
                    name="landlord"
                    value={draft.landlord}
                    onChange={(e) => update({ landlord: e.target.value })}
                    required
                    maxLength={250}
                    placeholder="Full name or company"
                  />
                </label>
                <details className="lease-outline">
                  <summary>Build a terms outline</summary>
                  <p>
                    Add headings to your draft, then fill in the agreed wording for each section.
                  </p>
                  <div>
                    {[
                      'Rent and payment dates',
                      'Security deposit',
                      'Utilities and services',
                      'Repairs and maintenance',
                      'Use of the premises',
                      'Renewal and notice',
                      'Handover',
                    ].map((heading) => (
                      <button
                        className="text-button"
                        key={heading}
                        type="button"
                        disabled={
                          draft.terms.split('\n').includes(heading) ||
                          draft.terms.length + heading.length + 3 > 30000
                        }
                        onClick={() =>
                          update({
                            terms:
                              (draft.terms.trim() ? draft.terms.trim() + '\n\n' : '') +
                              heading +
                              '\n',
                          })
                        }
                      >
                        <Plus size={13} />
                        {heading}
                      </button>
                    ))}
                  </div>
                </details>
                <label className="field">
                  Agreement terms
                  <textarea
                    name="terms"
                    rows={8}
                    value={draft.terms}
                    onChange={(e) => update({ terms: e.target.value })}
                    required
                    maxLength={30000}
                    placeholder="Enter the approved terms for this tenancy."
                  />
                </label>
                <div className="lease-bar">
                  <small>{draft.terms.length.toLocaleString()} / 30,000 characters</small>
                  <button
                    className="button dark"
                    disabled={busy || !draft.terms.trim() || !draft.landlord.trim()}
                  >
                    <FileSignature size={16} />
                    Save agreement
                  </button>
                </div>
                <details className="lease-preview" open>
                  <summary>Live preview</summary>
                  {preview && <Agreement lease={preview} />}
                </details>
              </form>
            ) : (
              <>
                <div className="lease-bar">
                  <h3>Agreement history</h3>
                  {exportsFor(records)}
                </div>
                <label className="field">
                  Saved version
                  <select
                    aria-label="Saved version"
                    value={current.id}
                    disabled={busy || working}
                    onChange={(e) => {
                      choose(e.target.value);
                      setError('');
                    }}
                  >
                    {records.map((l, i) => (
                      <option key={l.id} value={l.id}>
                        Version {records.length - i} &middot; {l.created} UTC &middot;{' '}
                        {copies.some((c) => c.lease_id === l.id)
                          ? 'Signed copy on file'
                          : 'Awaiting signature'}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="lease-actions">
                  <button
                    className="button dark"
                    disabled={working}
                    onClick={async () => {
                      setWorking(true);
                      setError('');
                      try {
                        const { agreementPdf } = await import('./lease-pdf');
                        await agreementPdf(current, facts(current));
                      } catch {
                        setError('Could not create the PDF. Use Print agreement to save a copy.');
                      } finally {
                        setWorking(false);
                      }
                    }}
                  >
                    <Download size={15} />
                    Agreement PDF
                  </button>
                  <button
                    className="button"
                    onClick={() => {
                      flushSync(() => setPaper(current));
                      window.print();
                      setPaper(null);
                    }}
                  >
                    <Printer size={15} /> Print agreement
                  </button>
                  {!signed.length && edit(current)}
                </div>
                <div className="lease-upload">
                  <label className="field">
                    <span>
                      <Upload size={15} />{' '}
                      {signed.length ? 'Add another signed page' : 'Upload signed copy'}
                    </span>
                    <small>PDF, JPEG, PNG or WebP &middot; Up to 2.7 MB per file</small>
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
                              lease_id: current.id,
                              expected_terms: current.terms,
                              file: await fileData(file),
                            }))
                          )
                            throw Error(
                              'Upload failed. Check the selected file and agreement version.',
                            );
                          setFilter('All tenants');
                          select(tenant.id);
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
                      Download signed copy {i + 1} &middot; {c.created} UTC &middot; {c.uploaded_by}
                    </button>
                  ))}
                </div>
                <Agreement lease={current} />
              </>
            )}
          </section>
        )}
      </div>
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
