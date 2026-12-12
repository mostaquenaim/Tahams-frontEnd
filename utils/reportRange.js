// Date ranges for the admin reports. Plain calendar dates ("2026-12-31"),
// always meant as Bangladesh days: the backend counts an order on the day
// it was placed in Bangladesh, from 00:00 on `from` to the end of `to`
// (both days included). Same rules as the backend's report-range.ts.

const DAY_MS = 24 * 60 * 60 * 1000;
const BD_OFFSET_MS = 6 * 60 * 60 * 1000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Longest report the backend accepts: two years. */
export const MAX_RANGE_DAYS = 731;

const dateToMs = (value) => {
  const m = DATE_RE.exec(String(value ?? ''));
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1) return null;
  const ms = Date.UTC(y, mo - 1, d);
  return new Date(ms).getUTCDate() === d ? ms : null;
};

const msToDate = (ms) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (date, days) => msToDate(dateToMs(date) + days * DAY_MS);

/** Today in Bangladesh, whatever the computer's own time zone. */
export const bdToday = (nowMs = Date.now()) => msToDate(nowMs + BD_OFFSET_MS);

export const rangeDays = (from, to) => {
  const a = dateToMs(from);
  const b = dateToMs(to);
  return a === null || b === null ? 0 : (b - a) / DAY_MS + 1;
};

/** Why a range can't be used, or '' when it can. */
export const rangeProblem = (from, to) => {
  if (!from || !to) return 'Choose a start and an end date.';
  if (dateToMs(from) === null || dateToMs(to) === null) return 'Enter real dates.';
  const days = rangeDays(from, to);
  if (days < 1) return 'The start date must be on or before the end date.';
  if (days > MAX_RANGE_DAYS) return 'A report can cover at most two years.';
  return '';
};

export const isValidRange = (from, to) => rangeProblem(from, to) === '';

export const RANGE_PRESETS = [
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: '90d', label: '90 days' },
  { key: 'month', label: 'This month' },
];

export const presetRange = (key, nowMs = Date.now()) => {
  const to = bdToday(nowMs);
  switch (key) {
    case '7d':
      return { from: addDays(to, -6), to };
    case '90d':
      return { from: addDays(to, -89), to };
    case 'month':
      return { from: `${to.slice(0, 8)}01`, to };
    case '30d':
    default:
      return { from: addDays(to, -29), to };
  }
};

/** The preset a range matches, or 'custom'. */
export const presetOf = (range, nowMs = Date.now()) =>
  RANGE_PRESETS.find((p) => {
    const r = presetRange(p.key, nowMs);
    return r.from === range.from && r.to === range.to;
  })?.key || 'custom';

/** The grouping the backend picks when none is sent. */
export const defaultGroupBy = (days) => (days <= 92 ? 'day' : days <= 366 ? 'week' : 'month');

/** "2026-12-01" .. "2026-12-31" -> "1 Dec 2026 – 31 Dec 2026" */
export const formatRange = (from, to) => {
  const fmt = (d) =>
    new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  return from === to ? fmt(from) : `${fmt(from)} – ${fmt(to)}`;
};
