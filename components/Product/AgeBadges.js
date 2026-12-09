import { ageBadges } from '../../utils/storeLabels';

// "Kids" / "Toddler" on a product photo, top right (utils/storeLabels.js
// decides). Above the "Sold out" haze so it stays readable. The photo link
// is `isolate`, so this z-index stays inside the card.
const AgeBadges = ({ product, small = false }) => {
  const badges = ageBadges(product);
  if (badges.length === 0) return null;
  return (
    <span
      className={`pointer-events-none absolute z-30 flex flex-col items-end gap-1 ${
        small ? 'right-2 top-2' : 'right-3 top-3'
      }`}
    >
      {badges.map((label) => (
        <span
          key={label}
          className={`rounded-full bg-white/95 font-semibold uppercase tracking-wide text-gray-900 shadow-sm ring-1 ring-gray-900/10 ${
            small ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[10px]'
          }`}
        >
          {label}
        </span>
      ))}
    </span>
  );
};

export default AgeBadges;
