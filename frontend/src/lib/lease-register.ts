export type Row = { id: string; [key: string]: string | number };
export const day = () => new Date().toISOString().slice(0, 10);
export function leaseRegister(
  tenants: Row[],
  units: Row[],
  leases: Row[],
  copies: Row[],
  today = day(),
  property?: Row,
) {
  const signed = new Set(copies.map((c) => c.lease_id));
  const latest = new Map<string, Row>();
  // The workspace returns versions newest first.
  for (const l of leases) if (!latest.has(String(l.tenant_id))) latest.set(String(l.tenant_id), l);
  const byId = new Map(units.map((u) => [u.id, u]));
  return tenants
    .map((t) => {
      const unit = byId.get(String(t.unit_id));
      const saved = latest.get(t.id);
      const days = Math.round((Date.parse(String(t.end)) - Date.parse(today)) / 86400000);
      const details = saved ? JSON.parse(String(saved.details)) : null;
      const changed =
        details &&
        ((property &&
          (details.property !== property.name || details.address !== property.address)) ||
          details.start !== t.start ||
          details.end !== t.end ||
          details.tenant !== t.name ||
          details.rent !== unit?.rent ||
          details.unit !== unit?.name);
      return {
        ...t,
        name: t.name,
        start: t.start,
        end: t.end,
        unit: unit?.name || '—',
        rent: unit?.rent ?? 0,
        days,
        agreement: saved?.id || '',
        stage: !saved
          ? 'Not prepared'
          : changed
            ? 'Details changed'
            : signed.has(saved.id)
              ? 'Signed'
              : 'Awaiting signature',
      };
    })
    .sort((a, b) => a.days - b.days);
}
export type Entry = ReturnType<typeof leaseRegister>[number];
export const expiring = (t: Entry) => t.days >= 0 && t.days <= 90;
export const dueLabel = (days: number) =>
  days < 0
    ? 'Expired'
    : days === 0
      ? 'Ends today'
      : 'Ends in ' + days + ' day' + (days === 1 ? '' : 's');
