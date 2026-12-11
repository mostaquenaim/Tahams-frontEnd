import { useMemo } from 'react';
import useMenu from '../../Hooks/useMenu';
import { littleStarTypeBadges, photoBadges } from '../../utils/storeLabels';

// Soft tint per badge: colour-coded, still quiet over a photo.
const STYLES = {
  Kids: { pill: 'bg-sky-50/95 text-sky-800 ring-sky-300/70', dot: 'bg-sky-500' },
  Toddler: { pill: 'bg-amber-50/95 text-amber-800 ring-amber-300/70', dot: 'bg-amber-500' },
};

// "Kids" / "Toddler" on a product photo, top right (utils/storeLabels.js
// decides: the product's own setting plus its Tahams Little Star menu
// labels). The menu is the header's cached query, so this costs no extra
// request. Above the "Sold out" haze so it stays readable. The photo link
// is `isolate`, so this z-index stays inside the card.
const AgeBadges = ({ product, small = false }) => {
  const { entries } = useMenu();
  const typeBadges = useMemo(() => littleStarTypeBadges(entries), [entries]);
  const badges = photoBadges(product, typeBadges);
  if (badges.length === 0) return null;
  return (
    <span
      className={`pointer-events-none absolute z-30 flex flex-col items-end gap-1 ${
        small ? 'right-2 top-2' : 'right-3 top-3'
      }`}
    >
      {badges.map((label) => {
        const style = STYLES[label] || STYLES.Kids;
        return (
          <span
            key={label}
            className={`inline-flex items-center gap-1.5 rounded-full font-semibold uppercase tracking-wider shadow-sm ring-1 backdrop-blur-sm ${style.pill} ${
              small ? 'px-2 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[10px]'
            }`}
          >
            <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
            {label}
          </span>
        );
      })}
    </span>
  );
};

export default AgeBadges;
