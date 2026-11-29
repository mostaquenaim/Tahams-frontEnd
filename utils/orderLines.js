// Order lines after items are cancelled or returned. The backend
// (src/Admin/order-totals.ts) keeps on each line:
//   Quantity / totalPrice                 what is still on the order (what is paid)
//   orderedQuantity / orderedTotalPrice   as ordered (null on older orders)
// and on the order: deliveryFee (what is paid) and orderedDeliveryFee (the
// fee before it was dropped; null = never dropped).
// Totals always add up Quantity/totalPrice - these helpers are for showing
// what changed.

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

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
