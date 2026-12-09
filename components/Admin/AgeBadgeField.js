import { AGE_BADGE_OPTIONS } from '../../utils/storeLabels';

// "Kids" / "Toddler" / no badge on the product's photos (utils/storeLabels.js).
// Picking a kids or toddler product type pre-selects it; the admin can change it.
export default function AgeBadgeField({ value, onChange }) {
  return (
    <fieldset>
      <legend className="sr-only">Photo badge</legend>
      <div role="radiogroup" className="flex flex-wrap gap-2">
        {AGE_BADGE_OPTIONS.map((option) => {
          const checked = (value || '') === option.value;
          return (
            <label
              key={option.value || 'none'}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition focus-within:ring-2 focus-within:ring-gray-400 focus-within:ring-offset-1 ${
                checked ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
              }`}
            >
              <input
                type="radio"
                name="ageBadge"
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          );
        })}
      </div>
      <p className="mt-1.5 text-xs text-gray-500">
        Shown on the product&rsquo;s photos. Picking a Kids or Toddler product type selects it for you; change it here if
        it&rsquo;s wrong.
      </p>
    </fieldset>
  );
}
