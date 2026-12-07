// The ONE price formula of the shop. Mirrors the backend
// (src/Admin/order-totals.ts chargedUnitPriceOf, used at checkout):
//
//   unit = ceil(price - discount + vat)   whole taka, rounded up
//   line = unit x quantity
//
// Every page that shows a price (cards, product page, wishlist, cart,
// checkout) must use these helpers, never its own rounding: the shopper
// sees the same number everywhere, and it is what they are charged.
//
// `price` is the base price before discount and VAT: the size's own price
// (cart line: item.variant.priceOverride; product page: the size picked)
// when it has one, else the product's selling price. Discount and VAT
// always come from the product.

export const basePrice = (product, priceOverride) =>
  priceOverride === null || priceOverride === undefined
    ? Number(product?.sellingPrice) || 0
    : Number(priceOverride) || 0;

// Rounded to 6 places first so float noise (949.0000000001) never adds a
// taka; same as the backend.
const roundUp = (n) => Math.ceil(Math.round(n * 1e6) / 1e6);

const pct = (base, percent) => (base * (Number(percent) || 0)) / 100;

/** What one unit is charged, VAT included, in whole taka. */
export const unitPrice = (product, priceOverride) => {
  const base = basePrice(product, priceOverride);
  return roundUp(
    base - pct(base, product?.discountPercentage) + pct(base, product?.vatPercentage),
  );
};

/**
 * The price to show for one unit: `now` is what is charged (VAT included),
 * `before` the price without the discount (for a struck-through price),
 * `vat` the VAT part of `now` (0 without VAT), so "now - vat" + "vat" adds
 * up to exactly what is charged.
 */
export const shownPrice = (product, priceOverride) => {
  const base = basePrice(product, priceOverride);
  const now = unitPrice(product, priceOverride);
  const withoutVat = roundUp(base - pct(base, product?.discountPercentage));
  const vat = Number(product?.vatPercentage) > 0 ? Math.max(0, now - withoutVat) : 0;
  const before = unitPrice({ ...product, discountPercentage: 0 }, priceOverride);
  return { now, before, vat, withoutVat: now - vat };
};

export const lineTotal = (item) =>
  unitPrice(item?.product, item?.variant?.priceOverride) *
  (Number(item?.Quantity) || 0);

export const cartSubtotal = (items) =>
  (items || []).reduce((sum, item) => sum + lineTotal(item), 0);

export const formatBDT = (amount) => `৳${Number(amount || 0).toLocaleString()}`;
