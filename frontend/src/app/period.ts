export function shift(month: string, offset: number) {
  const date = new Date(month + '-01T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}
export function range(anchor: string, preset: string, custom: string) {
  const index = Number(anchor.slice(5)) - 1;
  const end =
    preset === 'quarter'
      ? shift(anchor, 2 - (index % 3))
      : preset === 'year'
        ? anchor.slice(0, 4) + '-12'
        : anchor;
  const start =
    preset === 'custom'
      ? custom <= end
        ? custom
        : end
      : preset === 'quarter'
        ? shift(end, -2)
        : preset === 'year' || preset === 'ytd'
          ? end.slice(0, 4) + '-01'
          : shift(end, 1 - Number(preset));
  const format = (m: string) =>
    new Date(m + '-01T00:00:00Z').toLocaleDateString('en-GB', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  return {
    start,
    end,
    period: start === end ? format(end) : format(start) + ' – ' + format(end),
    includes: (value: unknown) => {
      const m = String(value).slice(0, 7);
      return m >= start && m <= end;
    },
  };
}
