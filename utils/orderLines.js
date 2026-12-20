// Order lines after items are cancelled or returned. The backend
// (src/Admin/order-totals.ts) keeps on each line:
//   Quantity / totalPrice                 what is still on the order (what is paid)
//   orderedQuantity / orderedTotalPrice   as ordered (null on older orders)
// and on the order: deliveryFee (what is paid) and orderedDeliveryFee (the
// fee before it was dropped; null = never dropped).
// Totals always add up Quantity/totalPrice - these helpers are for showing
// what changed.

import { basePrice, chargedUnitPrice } from './pricing';

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

/**
 * One unit's price as charged and before its discount, saved at checkout:
 *   { unit, regular, percent }   regular = null when there was no discount
 * or it can't be known.
 * null - show nothing extra - unless the unit price is whole taka AND
 * unit x Quantity is exactly the line's totalPrice: older orders (no unit
 * price, or a fractional one) or a line changed some other way never show a
 * price that doesn't add up to what was charged. Customers see this.
 *
 * Lines ordered before regularUnitPrice was saved, and only with
 * { derive: true } (admin pages): the price before discount is worked out
 * from today's base price (the size's own, else the selling price) if that
 * base reproduces the unit price charged; returned with derived: true. NOT
 * exact - rounding up means two bases can charge the same (999 and 1000 at
 * 20% off both charge 800), so a price changed since by a taka still
 * "matches". Never use it on customer pages.
 */
export const linePricing = (line, { derive = false } = {}) => {
  const unit = num(line?.unitPrice);
  const qty = num(line?.Quantity);
  const total = num(line?.totalPrice);
  if (
    !Number.isInteger(unit) ||
    unit <= 0 ||
    !Number.isInteger(qty) ||
    qty < 0 ||
    !Number.isFinite(total) ||
    unit * qty !== total
  ) {
    return null;
  }
  const percent = Number(line?.discountPercent) || 0;
  const none = { unit, regular: null, percent: 0, derived: false };
  if (!(percent > 0 && percent < 100)) return none;

  const saved = num(line?.regularUnitPrice);
  if (Number.isFinite(saved)) {
    return saved > unit
      ? { unit, regular: saved, percent, derived: false }
      : none;
  }

  if (derive) {
    const vat = line?.product?.vatPercentage;
    const base = basePrice(line?.product, line?.variant?.priceOverride);
    if (base > 0 && chargedUnitPrice(base, percent, vat) === unit) {
      const regular = chargedUnitPrice(base, 0, vat);
      if (regular > unit) return { unit, regular, percent, derived: true };
    }
  }
  return { unit, regular: null, percent, derived: false };
};

/**
 * The discount on what is still on the order: sum of (price before
 * discount - price charged) x units left. `complete` = every discounted line
 * has its price before discount known (otherwise the sum understates the
 * discount); `derived` = some of it was worked out (see linePricing).
 * Subtotal before discount = orderSums().items + discount.
 */
export const orderDiscount = (lines, opts) => {
  let discount = 0;
  let complete = true;
  let derived = false;
  for (const line of lines || []) {
    const p = linePricing(line, opts);
    if (!p?.percent) continue;
    if (!p.regular) {
      complete = false;
      continue;
    }
    discount += (p.regular - p.unit) * (Number(line.Quantity) || 0);
    if (p.derived) derived = true;
  }
  return { discount, complete, derived };
};

export const remainingQty = (line) => Number(line?.Quantity) || 0;

export const orderedQty = (line) => {
  const n = num(line?.orderedQuantity);
  return Number.isFinite(n) ? n : remainingQty(line);
};

/** Units taken off this line by cancellations/returns. */
export const removedQty = (line) =>
  Math.max(0, orderedQty(line) - remainingQty(line));

export const orderedLineTotal = (line) => {
  const n = num(line?.orderedTotalPrice);
  return Number.isFinite(n) ? n : Number(line?.totalPrice) || 0;
};

/** The fee before it was dropped, or null if it never was. */
export const droppedDeliveryFee = (history) => {
  const n = num(history?.orderedDeliveryFee);
  return Number.isFinite(n) && n !== (Number(history?.deliveryFee) || 0)
    ? n
    : null;
};

/** Left the shop: a removal is a return, before that a cancellation. */
export const hasShipped = (history) =>
  !!(
    history?.droppedOffDate ||
    history?.outDate ||
    history?.deliveredDate ||
    history?.returnDate
  );

export const removedWord = (history) =>
  hasShipped(history) ? 'returned' : 'cancelled';

/** Sums for an order's lines; `changed` = anything taken off. */
export const orderSums = (lines, history) => {
  const list = lines || [];
  const items = list.reduce((s, l) => s + (Number(l?.totalPrice) || 0), 0);
  const orderedItems = list.reduce((s, l) => s + orderedLineTotal(l), 0);
  const fee = Number(history?.deliveryFee) || 0;
  const droppedFee = droppedDeliveryFee(history);
  const orderedFee = droppedFee ?? fee;
  return {
    items,
    fee,
    total: items + fee,
    orderedTotal: orderedItems + orderedFee,
    droppedFee,
    changed:
      list.some((l) => removedQty(l) > 0) ||
      orderedItems !== items ||
      droppedFee !== null,
  };
};
