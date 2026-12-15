// Shop events for Google Analytics 4, sent through Google Tag Manager
// (GTM loads on every storefront page: pages/_app.js). GTM's "Shop events"
// trigger forwards these to GA4 with the `ecommerce` data below.
//
// Rules:
// - GA4's own event names and fields
//   (https://developers.google.com/analytics/devtools/ga4/reference/events),
//   so its shop reports (revenue, best sellers, checkout funnel) work.
// - Prices are exactly what is charged (utils/pricing.js), in whole taka.
// - NEVER personal data: no names, emails, phone numbers or addresses.
//   Google Analytics' terms forbid it.
// - Tracking must never break the shop: every failure is swallowed.
import { lineTotal, shownPrice, unitPrice } from './pricing';
import { listedTypes } from './variants';

export const CURRENCY = 'BDT';

const text = (value) => (typeof value === 'string' ? value.trim() : '');

// Series > category > product type of a product type row
// (psc.category / cart.category, with .category.category loaded).
const categoriesOf = (type) => {
  const out = {};
  const series = text(type?.category?.category?.name);
  const category = text(type?.category?.name);
  const name = text(type?.name);
  if (series) out.item_category = series;
  if (category) out.item_category2 = category;
  if (name) out.item_category3 = name;
  return out;
};

const variantOf = (colour, size) => {
  const parts = [text(colour), text(size)].filter(Boolean);
  return parts.length ? parts.join(' / ') : undefined;
};

// One GA4 item. `price` is one unit as charged; `discount` how much less
// than without a discount (both whole taka).
const item = ({ product, priceOverride, quantity, type, colour, size, now }) => {
  const shown = shownPrice(product, priceOverride, now);
  const price = unitPrice(product, priceOverride, now);
  const out = {
    item_id: String(product?.productId || product?.id || ''),
    item_name: text(product?.name),
    item_brand: 'Tahams',
    ...categoriesOf(type),
    price,
    quantity: Math.max(1, Number(quantity) || 1),
  };
  const discount = Math.max(0, shown.before - price);
  if (discount > 0) out.discount = discount;
  const variant = variantOf(colour, size);
  if (variant) out.item_variant = variant;
  return out;
};

/** A product on its own page (`type`: the product type row, if known). */
export const productItem = ({ product, priceOverride = null, quantity = 1, type, colour, size, now }) =>
  item({
    product,
    priceOverride,
    quantity,
    type: type || listedTypes(product)[0],
    colour: colour ?? product?.color?.name,
    size,
    now,
  });

/** A cart / order line from the API (product, variant, category loaded). */
export const cartLineItem = (line, now) =>
  item({
    product: line?.product,
    priceOverride: line?.variant?.priceOverride ?? null,
    quantity: line?.Quantity,
    type: line?.category,
    colour: line?.colorName ?? line?.product?.color?.name,
    size: line?.size || [line?.maleSize, line?.femaleSize].filter(Boolean).join(' + '),
    now,
  });

/** Total of GA4 items (price x quantity), whole taka. */
export const itemsValue = (items) =>
  items.reduce((sum, i) => sum + (Number(i.price) || 0) * (Number(i.quantity) || 0), 0);

/** Cart lines as GA4 items, and their total exactly as the cart charges it. */
export const cartItems = (lines, now) => {
  const list = (lines || []).filter((line) => line?.product);
  return {
    items: list.map((line) => cartLineItem(line, now)),
    value: list.reduce((sum, line) => sum + lineTotal(line, now), 0),
  };
};

/**
 * Sends one shop event. `build` returns the GA4 `ecommerce` data (no
 * personal data); it runs inside the try, so a surprise in the data can
 * never break the page or the purchase. The previous event's data is
 * cleared first (Google's advice), so fields never leak from one event into
 * the next.
 */
export const trackShopEvent = (event, build) => {
  try {
    if (typeof window === 'undefined') return;
    const ecommerce = build();
    if (!ecommerce || !Array.isArray(ecommerce.items) || ecommerce.items.length === 0) return;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ ecommerce: null });
    window.dataLayer.push({ event, ecommerce: { currency: CURRENCY, ...ecommerce } });
  } catch (error) {
    console.error('Analytics event failed:', error);
  }
};
