import { Field, Input } from './index';

const MAX_DISPLAY_PRIORITY = 999999; // same limit as the backend

// The form's error for a typed priority, or undefined. Empty means 0.
export const displayPriorityError = (value) => {
  const text = String(value ?? '').trim();
  if (text === '' || (/^\d+$/.test(text) && Number(text) <= MAX_DISPLAY_PRIORITY)) return undefined;
  return `Display priority must be a whole number from 0 to ${MAX_DISPLAY_PRIORITY}.`;
};

// Where the product comes on category and product type pages
// (utils/catalog.js byDisplayOrder).
export default function DisplayPriorityField({ value, onChange, error }) {
  return (
    <Field
      label="Display priority"
      htmlFor="field-displayPriority"
      error={error}
      hint="A higher number shows earlier on category and product type pages. Same number: newest first. Sold-out products always come last."
    >
      <Input
        id="field-displayPriority"
        type="number"
        min={0}
        max={MAX_DISPLAY_PRIORITY}
        step={1}
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="0"
        className="w-full sm:w-40"
      />
    </Field>
  );
}
