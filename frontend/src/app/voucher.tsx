'use client';

import { useState, type PointerEvent } from 'react';
import { expenseCategories, expenseTypes } from '../lib/expense-options';
import './voucher.css';

type Row = { id: string; [key: string]: string | number };
type Stroke = [number, number][];

export function ExpenseOptions({
  initial = '',
  categories,
}: {
  initial?: string;
  categories: string[];
}) {
  const [category, setCategory] = useState(initial);
  const choices = [
    ...new Set([...expenseCategories, ...categories, initial].filter(Boolean)),
  ].sort();
  return (
    <>
      <label className="field">
        Expense category
        <select
          aria-label="Expense category"
          name={category === '+' ? undefined : 'category'}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          required
        >
          <option value="" disabled>
            Choose a category
          </option>
          {choices.map((c) => (
            <option key={c}>{c}</option>
          ))}
          <option value="+">Add a category…</option>
        </select>
      </label>
      {category === '+' && (
        <label className="field">
          New category
          <input name="category" maxLength={250} required />
        </label>
      )}
      <label className="field">
        Expense type
        <select name="expense_type" aria-label="Expense type" defaultValue="Operating">
          {expenseTypes.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
    </>
  );
}

function lines(ink: Stroke[]) {
  return ink.map((points, i) => (
    <polyline
      key={i}
      points={points.map((p) => p.join(',')).join(' ')}
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  ));
}

export function SignVoucher({
  voucher,
  name,
  amount,
}: {
  voucher: Row;
  name: string;
  amount: string;
}) {
  const [ink, setInk] = useState<Stroke[]>([]);
  function point(e: PointerEvent<SVGSVGElement>): [number, number] {
    const rect = e.currentTarget.getBoundingClientRect();
    return [
      Math.max(0, Math.min(400, Math.round(((e.clientX - rect.left) * 400) / rect.width))),
      Math.max(0, Math.min(110, Math.round(((e.clientY - rect.top) * 110) / rect.height))),
    ];
  }
  return (
    <>
      <input type="hidden" name="id" value={voucher.id} />
      <input type="hidden" name="decision" value="Approved" />
      <input type="hidden" name="ink" value={JSON.stringify(ink.filter((s) => s.length > 1))} />
      <div className="pv-summary">
        <small>
          {voucher.id} · {voucher.date}
        </small>
        <strong>
          {amount} · {voucher.payee}
        </strong>
        <span>{voucher.description}</span>
        <small>Prepared by {voucher.prepared_by}</small>
      </div>
      <label className="field">
        Type your name to sign
        <input name="signature" autoComplete="off" required maxLength={100} placeholder={name} />
        <small>
          Enter {name} exactly. Your signature and approval time will appear on this voucher.
        </small>
      </label>
      <div className="pv-ink-heading">
        Draw signature (optional)
        <button type="button" className="text-button" onClick={() => setInk([])}>
          Clear drawing
        </button>
      </div>
      <svg
        className="pv-pad"
        aria-label="Draw signature"
        viewBox="0 0 400 110"
        preserveAspectRatio="none"
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0 || ink.length >= 80) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const p = point(e);
          setInk((prev) => [...prev, [p]]);
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const p = point(e);
          setInk((prev) => {
            const stroke = prev.at(-1);
            if (!stroke || prev.reduce((n, s) => n + s.length, 0) >= 2000) return prev;
            return [...prev.slice(0, -1), [...stroke, p]];
          });
        }}
      >
        {lines(ink)}
      </svg>
    </>
  );
}

export function VoucherSignature({ voucher }: { voucher: Row }) {
  if (!voucher.signer) return null;
  const ink: Stroke[] = JSON.parse(String(voucher.ink || '[]'));
  return (
    <section className="pv-signed">
      <small>OWNER SIGNATURE</small>
      {ink.length ? (
        <svg viewBox="0 0 400 110" aria-label="Owner signature">
          {lines(ink)}
        </svg>
      ) : (
        <em>{voucher.signer}</em>
      )}
      <span>
        Signed electronically by {voucher.signer} ·{' '}
        {String(voucher.signed_at).slice(0, 19).replace('T', ' ')} UTC
      </span>
    </section>
  );
}
