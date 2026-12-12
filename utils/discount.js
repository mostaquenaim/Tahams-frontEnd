// Discount rules shared by admin forms. Mirrors the backend
// (Tahams-backend src/Pricing/discounts.ts parseDiscountInput, which
// decides): a discount is a whole number from 0 to 100, with an optional
// start and end in Bangladesh time. 0 means no discount (and no dates).
// No React here, so any form can reuse it.

import { bdInputToMs, formatBd, toBdInput } from './bdTime';
import { discountStatus, timeOf } from './discounts';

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

/* ---- start and end ------------------------------------------------ */

// The form's start/end inputs (datetime-local, Bangladesh time) for a
// stored window. '' = no date.
export const windowInputs = (stored) => ({
  startsAt: stored?.startsAt ? toBdInput(stored.startsAt) : '',
  endsAt: stored?.endsAt ? toBdInput(stored.endsAt) : '',
});

// An input left as it was loaded sends the STORED instant (it may have
// seconds the input can't show; the backend accepts a stored value as is).
const sameAsStored = (input, stored) => !!stored && input === toBdInput(stored);

/**
 * { startsAt?, endsAt? } errors for a window. `stored`: the saved window
 * ({ startsAt, endsAt }), so an unchanged end that has passed is accepted.
 * Dates are ignored when the discount is 0 or invalid.
 */
export const windowErrors = ({ discount, startsAt, endsAt, now, stored = null }) => {
  const errors = {};
  if (!(parseDiscount(discount) > 0)) return errors;
  const start = startsAt ? bdInputToMs(startsAt) : null;
  const end = endsAt ? bdInputToMs(endsAt) : null;
  if (startsAt && !Number.isFinite(start)) errors.startsAt = 'Enter a date and time.';
  if (endsAt && !Number.isFinite(end)) errors.endsAt = 'Enter a date and time.';
  if (errors.startsAt || errors.endsAt) return errors;
  const endUnchanged = sameAsStored(endsAt, stored?.endsAt);
  if (start !== null && end !== null && end <= start) {
    errors.endsAt = 'The discount must end after it starts.';
  } else if (end !== null && end <= now && !endUnchanged) {
    errors.endsAt = 'This time has already passed.';
  }
  return errors;
};

/** { startsAt, endsAt } to send: ISO with +06:00, the stored value if unchanged, or null. */
export const windowPayload = ({ discount, startsAt, endsAt, stored = null }) => {
  if (!(parseDiscount(discount) > 0)) return { startsAt: null, endsAt: null };
  const one = (input, saved) => {
    if (!input) return null;
    if (sameAsStored(input, saved)) return new Date(timeOf(saved)).toISOString();
    return `${input}:00+06:00`;
  };
  return { startsAt: one(startsAt, stored?.startsAt), endsAt: one(endsAt, stored?.endsAt) };
};

/* ---- labels ------------------------------------------------------- */

export const STATUS_LABELS = {
  live: { label: 'Live', tone: 'success' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  ended: { label: 'Ended', tone: 'neutral' },
  none: { label: 'No discount', tone: 'neutral' },
};

/** "live" | "scheduled" | "ended" | "none" for a window at `now`. */
export const windowStatus = (w, now) => discountStatus(w, now);

/** "From 12 Dec 2026, 10:00 am until 20 Dec 2026, 11:59 pm", "Until …", "From …", "No end date". */
export const describeWindow = ({ startsAt, endsAt }) => {
  if (startsAt && endsAt) return `${formatBd(startsAt)} – ${formatBd(endsAt)}`;
  if (startsAt) return `From ${formatBd(startsAt)}, no end date`;
  if (endsAt) return `Until ${formatBd(endsAt)}`;
  return 'No start or end date';
};

/* ---- the product-type form ------------------------------------------ */

// { discount?, categories?, startsAt?, endsAt? }; empty when valid.
export const validateBulkDiscount = ({ discount, selectedIds, startsAt, endsAt, now }) => {
  const errors = { ...windowErrors({ discount, startsAt, endsAt, now }) };
  const discountMessage = discountError(discount);
  if (discountMessage) errors.discount = discountMessage;
  if (!selectedIds?.length) errors.categories = 'Select at least one product type.';
  return errors;
};

export const hasErrors = (errors) => Object.keys(errors).length > 0;
