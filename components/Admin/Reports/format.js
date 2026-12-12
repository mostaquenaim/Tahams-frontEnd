// Number formats shared by the report pages and their Excel exports.

const isNum = (v) => v !== null && v !== undefined && Number.isFinite(Number(v));

/** ৳12,345 (whole taka, as the dashboard). '—' when missing/hidden. */
export const taka = (v) => (isNum(v) ? `৳${Math.round(Number(v)).toLocaleString('en-US')}` : '—');

export const count = (v) => (isNum(v) ? Math.round(Number(v)).toLocaleString('en-US') : '—');

/** 0.1234 -> 12.3% */
export const percent = (v, digits = 1) =>
  isNum(v) ? `${(Number(v) * 100).toFixed(digits).replace(/\.0+$/, '')}%` : '—';

/** Hours -> "45 min" / "6 h" / "2 d 4 h". */
export const duration = (hours) => {
  if (!isNum(hours)) return '—';
  const h = Number(hours);
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 24) return `${Math.round(h * 10) / 10} h`;
  const d = Math.floor(h / 24);
  const rest = Math.round(h - d * 24);
  return rest ? `${d} d ${rest} h` : `${d} d`;
};

/** "2026-12-01 14:05" (Bangladesh wall clock from the API) -> "1 Dec 2026, 2:05 pm" */
export const bdDateTime = (wall) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?$/.exec(String(wall || ''));
  if (!m) return '—';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)));
  const opts = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' };
  if (m[4] !== undefined) Object.assign(opts, { hour: 'numeric', minute: '2-digit', hour12: true });
  return d.toLocaleString('en-GB', opts);
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Trend bucket key -> axis label. day "2026-12-05", week (its Saturday), month "2026-12". */
export const bucketLabel = (bucket, groupBy) => {
  const [y, m, d] = String(bucket).split('-').map(Number);
  if (groupBy === 'month') return `${MONTHS[m - 1]} ${y}`;
  const label = `${d} ${MONTHS[m - 1]}`;
  return groupBy === 'week' ? `Wk ${label}` : label;
};

export const DISCOUNT_SOURCE_LABELS = {
  product: 'Product discount',
  type: 'Product type discount',
  unknown: 'Discount (source not saved)',
  none: 'No discount, or not recorded',
};
