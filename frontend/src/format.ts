export const formatNumber = (value: number | null | undefined, digits = 0) =>
  value === null || value === undefined || !Number.isFinite(value)
    ? "Unavailable"
    : new Intl.NumberFormat("en", {
        maximumFractionDigits: digits,
        minimumFractionDigits: digits,
      }).format(value);
export function dateLabel(value: string, year = false) {
  const utc =
    /^\d{4}-\d{2}-\d{2}T/.test(value) && !/(Z|[+-]\d{2}:\d{2})$/i.test(value)
      ? value + "Z"
      : value;
  const date = new Date(utc);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        ...(year ? { year: "numeric" as const } : {}),
        timeZone: "UTC",
      }).format(date)
    : value;
}
export function observedGrowth(
  points: { revenue: number | null; observed: boolean }[],
): number | null {
  if (points.length < 56) return null;
  const recent = points.slice(-56);
  if (
    recent.some(
      (point) =>
        !point.observed ||
        point.revenue === null ||
        !Number.isFinite(point.revenue),
    )
  )
    return null;
  const prior = recent
    .slice(0, 28)
    .reduce((sum, p) => sum + (p.revenue as number), 0);
  const current = recent
    .slice(28)
    .reduce((sum, p) => sum + (p.revenue as number), 0);
  return prior > 0 ? (current / prior - 1) * 100 : null;
}
