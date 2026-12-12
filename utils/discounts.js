// Automatic discounts: the ONE rule, mirrored from the backend
// (src/Pricing/discounts.ts, which checkout uses). Keep the two identical:
// a change here needs the same change there (they were checked against
// each other on 20,000 random products and moments; see the backend's
// docs/DISCOUNTS.md).
//
// A product has its own discount, and each product type it is listed in can
// have one (copied onto the product as `typeDiscounts`). Each has a percent
// and an optional window. The shopper gets the HIGHEST live one, never two
// added together; the product's own wins a tie.
//
//   live = percent > 0 AND (no start OR now >= start) AND (no end OR now < end)

export const timeOf = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const t = v instanceof Date ? v.getTime() : Date.parse(String(v));
  return Number.isFinite(t) ? t : null;
};

const percentOf = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
};

export const isLive = (w, now) => {
  if (percentOf(w?.percent) <= 0) return false;
  const start = timeOf(w.startsAt);
  const end = timeOf(w.endsAt);
  return (start === null || now >= start) && (end === null || now < end);
};

export const discountWindows = (p) => [
  {
    source: 'product',
    typeId: null,
    percent: percentOf(p?.discountPercentage),
    startsAt: p?.discountStartsAt ?? null,
    endsAt: p?.discountEndsAt ?? null,
  },
  ...(Array.isArray(p?.typeDiscounts) ? p.typeDiscounts : []).map((t) => ({
    source: 'type',
    typeId: Number(t?.typeId) || null,
    percent: percentOf(t?.percent),
    startsAt: t?.startsAt ?? null,
    endsAt: t?.endsAt ?? null,
  })),
];

const NONE = { percent: 0, source: null, typeId: null, endsAt: null };

/** The discount the shopper gets at `now` (ms, server clock). */
export function bestDiscount(p, now) {
  let best = NONE;
  for (const w of discountWindows(p)) {
    if (!isLive(w, now)) continue;
    if (w.percent > best.percent) {
      best = { percent: w.percent, source: w.source, typeId: w.typeId, endsAt: timeOf(w.endsAt) };
    }
  }
  return best;
}

/** The next start or end after `now`, or null. */
export function nextDiscountChange(p, now) {
  let next = null;
  for (const w of discountWindows(p)) {
    if (percentOf(w.percent) <= 0) continue;
    for (const t of [timeOf(w.startsAt), timeOf(w.endsAt)]) {
      if (t !== null && t > now && (next === null || t < next)) next = t;
    }
  }
  return next;
}

/** "live" | "scheduled" | "ended" | "none", for admin labels. */
export function discountStatus(w, now) {
  if (percentOf(w?.percent) <= 0) return 'none';
  if (isLive(w, now)) return 'live';
  const start = timeOf(w.startsAt);
  return start !== null && now < start ? 'scheduled' : 'ended';
}
