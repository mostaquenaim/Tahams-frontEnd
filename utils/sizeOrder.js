// The order sizes are shown in, everywhere (product page, admin form, stock
// modal). Sizes have no order column and were created over the years
// (XS after 3XL), so neither the size id nor the listing row id is a usable
// order. Sort by the name instead:
//   XXS, XS, S, M, L, XL, 2XL/XXL, 3XL/XXXL ... 10XL,
//   then sizes that start with a number (kids' ages, waist, ml) by number,
//   then anything else, then "Free size" / "One size".
// Ties (and unknown names) keep the size id order.

const LETTER = /^(\d*)(X*)(S|M|L)$/;

/** A number to sort by; lower comes first. */
export function sizeRank(name) {
  const n = String(name ?? '').toUpperCase().replace(/\s+/g, '');
  if (!n) return 0; // "no size"
  const m = n.match(LETTER);
  if (m && !(m[1] && !m[2]) && !(m[3] === 'M' && (m[1] || m[2]))) {
    // 2XL / XXL / XL / XS / 2XS; M has no X form
    const xs = m[1] ? Number(m[1]) : m[2].length;
    const value =
      m[3] === 'S' ? -xs : m[3] === 'M' ? 1 : xs === 0 ? 2 : 2 + xs;
    return 1000 + value * 10;
  }
  if (/^(FREE|ONE)SIZE$/.test(n)) return 9000;
  const num = n.match(/^\d+(\.\d+)?/);
  if (num) return 3000 + Math.min(Number(num[0]), 4999) / 1000;
  return 8000;
}

const idNum = (id) => (Number.isFinite(Number(id)) ? Number(id) : 1e9);

/** Compare two sizes given as { name, id }. */
export const compareSizes = (a, b) =>
  sizeRank(a?.name) - sizeRank(b?.name) || idNum(a?.id) - idNum(b?.id);

/** A copy of `sizes` ({ id, name }) in display order. */
export const sortSizes = (sizes) => [...(sizes || [])].sort(compareSizes);
