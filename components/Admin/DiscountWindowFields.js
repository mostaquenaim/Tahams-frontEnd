import { Badge, Input } from './AdminUI';
import { Field } from './AdminForm';
import { STATUS_LABELS, parseDiscount } from '../../utils/discount';

// "Starts" and "Ends" of a discount, in Bangladesh time (utils/bdTime).
// Both optional: no start = from now, no end = until it is changed. Rules
// in utils/discount.js (windowErrors / windowPayload).
//
//   <DiscountWindowFields idPrefix="product" discount={form.discount}
//     startsAt={form.startsAt} endsAt={form.endsAt}
//     onChange={(key, value) => ...} errors={errors} status="live" />
export default function DiscountWindowFields({
  idPrefix,
  discount,
  startsAt,
  endsAt,
  onChange,
  errors = {},
  status, // optional: 'live' | 'scheduled' | 'ended' | 'none' of the SAVED discount
}) {
  const startsId = `${idPrefix}-starts`;
  const endsId = `${idPrefix}-ends`;
  const off = !(parseDiscount(discount) > 0);
  const s = status && STATUS_LABELS[status];
  return (
    <div className="space-y-2">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Starts"
          htmlFor={startsId}
          optional
          error={errors.startsAt}
          hint={off ? 'Set a discount first.' : 'Bangladesh time. Empty: from now.'}
        >
          <div className="flex gap-2">
            <Input
              id={startsId}
              type="datetime-local"
              step={60}
              value={off ? '' : startsAt}
              disabled={off}
              onChange={(e) => onChange('startsAt', e.target.value)}
              className="w-full"
            />
            {!off && startsAt && (
              <button
                type="button"
                className="shrink-0 text-xs font-medium text-gray-500 hover:text-gray-900"
                onClick={() => onChange('startsAt', '')}
              >
                Clear
              </button>
            )}
          </div>
        </Field>
        <Field
          label="Ends"
          htmlFor={endsId}
          optional
          error={errors.endsAt}
          hint={off ? 'Set a discount first.' : 'Bangladesh time. Empty: no end date.'}
        >
          <div className="flex gap-2">
            <Input
              id={endsId}
              type="datetime-local"
              step={60}
              value={off ? '' : endsAt}
              disabled={off}
              onChange={(e) => onChange('endsAt', e.target.value)}
              className="w-full"
            />
            {!off && endsAt && (
              <button
                type="button"
                className="shrink-0 text-xs font-medium text-gray-500 hover:text-gray-900"
                onClick={() => onChange('endsAt', '')}
              >
                Clear
              </button>
            )}
          </div>
        </Field>
      </div>
      {s && (
        <p className="flex items-center gap-2 text-xs text-gray-500">
          Saved discount: <Badge tone={s.tone}>{s.label}</Badge>
        </p>
      )}
    </div>
  );
}
