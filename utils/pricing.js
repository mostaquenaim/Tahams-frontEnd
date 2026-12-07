// Cart/checkout pricing. Mirrors the backend (AdminService.createNewCartObject):
// each line is ceil((price - discount + vat) * quantity), so what customers
// see here is exactly what they are charged.
//
// `price` is the base price before discount and VAT: the size's own price
// (cart line: item.variant.priceOverride; product page: the size picked)
// when it has one, else the product's selling price. Discount and VAT
// always come from the product.

export const basePrice = (product, priceOverride) =>
  priceOverride === null || priceOverride === undefined
    ? Number(product?.sellingPrice) || 0
    : Number(priceOverride) || 0;

export const unitPrice = (product, priceOverride) => {
  const base = basePrice(product, priceOverride);
  const discount = (base * (Number(product?.discountPercentage) || 0)) / 100;
  const vat = (base * (Number(product?.vatPercentage) || 0)) / 100;
  return base - discount + vat;
};

export const lineTotal = (item) =>
  Math.ceil(
    unitPrice(item?.product, item?.variant?.priceOverride) *
      (Number(item?.Quantity) || 0),
  );

export const cartSubtotal = (items) =>
  (items || []).reduce((sum, item) => sum + lineTotal(item), 0);

export const formatBDT = (amount) => `৳${Number(amount || 0).toLocaleString()}`;
