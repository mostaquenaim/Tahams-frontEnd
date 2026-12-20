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
// when it has one, else the product's selling price.
//
// The discount is the ONE that applies at `now` (utils/discounts.js: the
// highest live one of the product's own and its product types', never two
// added). Pass `now` from usePriceNow() (Contexts/PriceClock.js) so the page
// re-draws when a discount starts or ends; without it the server clock's
// current time is used.
import { bestDiscount } from './discounts';
import { serverNow } from '../Contexts/PriceClock';

export const basePrice = (product, priceOverride) =>
  priceOverride === null || priceOverride === undefined
    ? Number(product?.sellingPrice) || 0
    : Number(priceOverride) || 0;

// Rounded to 6 places first so float noise (949.0000000001) never adds a
// taka; same as the backend.
const roundUp = (n) => Math.ceil(Math.round(n * 1e6) / 1e6);

const pct = (base, percent) => (base * (Number(percent) || 0)) / 100;

/** The discount percent that applies at `now` (0 = none). */
export const discountOf = (product, now = serverNow()) => bestDiscount(product, now).percent;

/** The formula itself, for a known base price, discount % and VAT %. */
export const chargedUnitPrice = (base, discountPercent, vatPercent) =>
  roundUp(base - pct(base, discountPercent) + pct(base, vatPercent));

/** What one unit is charged, VAT included, in whole taka. */
export const unitPrice = (product, priceOverride, now = serverNow()) =>
  chargedUnitPrice(
    basePrice(product, priceOverride),
    discountOf(product, now),
    product?.vatPercentage,
  );

/**
 * The price to show for one unit: `now` is what is charged (VAT included),
 * `before` the price without any discount (for a struck-through price),
 * `vat` the VAT part of `now` (0 without VAT), so "now - vat" + "vat" adds
 * up to exactly what is charged; `percent` the discount that applies.
 */
export const shownPrice = (product, priceOverride, at = serverNow()) => {
  const base = basePrice(product, priceOverride);
  const percent = discountOf(product, at);
  const now = unitPrice(product, priceOverride, at);
  const withoutVat = roundUp(base - pct(base, percent));
  const vat = Number(product?.vatPercentage) > 0 ? Math.max(0, now - withoutVat) : 0;
  const before = roundUp(base + pct(base, product?.vatPercentage));
  return { now, before, vat, withoutVat: now - vat, percent };
};

export const lineTotal = (item, now = serverNow()) =>
  unitPrice(item?.product, item?.variant?.priceOverride, now) * (Number(item?.Quantity) || 0);

export const cartSubtotal = (items, now = serverNow()) =>
  (items || []).reduce((sum, item) => sum + lineTotal(item, now), 0);

export const formatBDT = (amount) => `৳${Number(amount || 0).toLocaleString()}`;
