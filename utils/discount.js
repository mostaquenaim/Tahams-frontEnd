// Discount rules shared by admin forms. Mirrors the backend
// (Tahams-backend src/Admin/DTOs/update-discount.dto.ts):
// product.discountPercentage is an integer column, so a discount is a whole
// number from 0 to 100. No React here, so any form can reuse it.

export const MIN_DISCOUNT = 0;
export const MAX_DISCOUNT = 100;

const WHOLE_NUMBER = /^\d+$/;

// The discount as a number, or null when the text isn't a valid discount.
export const parseDiscount = (value) => {
  const text = String(value ?? '').trim();
  if (!WHOLE_NUMBER.test(text)) return null;
  const number = Number(text);
  return number >= MIN_DISCOUNT && number <= MAX_DISCOUNT ? number : null;
};

// Error message for one discount value, or undefined when it's valid.
export const discountError = (value) => {
  const text = String(value ?? '').trim();
  if (text === '') return 'Enter a discount percentage.';
  if (parseDiscount(text) === null) {
    return `Enter a whole number from ${MIN_DISCOUNT} to ${MAX_DISCOUNT}.`;
  }
  return undefined;
};

// { discount?, categories? }; empty when the bulk discount form is valid.
export const validateBulkDiscount = ({ discount, selectedIds }) => {
  const errors = {};
  const discountMessage = discountError(discount);
  if (discountMessage) errors.discount = discountMessage;
  if (!selectedIds?.length) errors.categories = 'Select at least one product type.';
  return errors;
};

export const hasErrors = (errors) => Object.keys(errors).length > 0;
