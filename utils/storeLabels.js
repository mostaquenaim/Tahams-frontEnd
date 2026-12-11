import { useEffect, useRef } from 'react';

// "Kids" / "Toddler" badge on product photos (top right). Two sources:
// 1. The product's own setting, product.ageBadge: 'kids', 'toddler' or null,
//    chosen on the add / edit product form (backend src/Admin/age-badge).
//    A card product already carries it (`ageBadges`).
// 2. The menu: a product type under Tahams Little Star (a menu group, series
//    or category of that name) whose label says "Kids" or "Toddler" gives
//    that badge (littleStarTypeBadges, from Hooks/useMenu.js).
// photoBadges puts the two together.
//
// (Menu names - groups, series, labels - are data, managed in the admin
// panel: see the backend's docs/MENU.md.)

export const AGE_BADGE_OPTIONS = [
  { value: '', label: 'None' },
  { value: 'kids', label: 'Kids' },
  { value: 'toddler', label: 'Toddler' },
];

const LABELS = { kids: 'Kids', toddler: 'Toddler' };
const BADGE_ORDER = ['Kids', 'Toddler'];

const KIDS = /\bkids?\b/i;
const TODDLER = /\btoddlers?\b/i;
const LITTLE_STAR = /\blittle[\s-]*star\b/i;

export const ageBadges = (product) => {
  if (Array.isArray(product?.ageBadges)) return product.ageBadges;
  const label = LABELS[product?.ageBadge];
  return label ? [label] : [];
};

const labelBadges = (label) => [
  ...(KIDS.test(label || '') ? ['Kids'] : []),
  ...(TODDLER.test(label || '') ? ['Toddler'] : []),
];

// Product type id (string) -> badges its menu label gives, for the types
// under Tahams Little Star. `entries`: useMenu().entries.
export const littleStarTypeBadges = (entries = []) => {
  const byType = new Map();
  const visitSeries = (series, inLittleStar) => {
    const seriesIn = inLittleStar || LITTLE_STAR.test(series?.name || '');
    (series?.categories || []).forEach((category) => {
      if (!seriesIn && !LITTLE_STAR.test(category?.name || '')) return;
      (category.sections || []).forEach((section) => {
        const badges = labelBadges(section?.label);
        if (badges.length === 0) return;
        (section.types || []).forEach((type) => {
          const key = String(type?.id);
          byType.set(key, [...new Set([...(byType.get(key) || []), ...badges])]);
        });
      });
    });
  };
  entries.forEach((entry) => {
    if (entry?.kind === 'group') {
      const groupIn = LITTLE_STAR.test(entry.name || '');
      (entry.series || []).forEach((series) => visitSeries(series, groupIn));
    } else {
      visitSeries(entry, false);
    }
  });
  return byType;
};

// The badges a product photo shows: its own setting plus what the Little Star
// labels of its product types give, Kids before Toddler.
export const photoBadges = (product, typeBadges) => {
  const found = new Set(ageBadges(product));
  if (typeBadges?.size) {
    (product?.pscs || []).forEach((psc) =>
      (typeBadges.get(String(psc?.category?.id)) || []).forEach((badge) => found.add(badge)),
    );
  }
  return BADGE_ORDER.filter((badge) => found.has(badge));
};

// The form's pre-selection only: the badge the chosen product types' names
// point to ("Kids", "Kids - Boys" -> kids; "Toddler" -> toddler; kids wins
// when both). `types` are product types with category.category loaded.
export const suggestAgeBadge = (types = []) => {
  const names = types.flatMap((t) => [t?.name, t?.category?.name, t?.category?.category?.name]).filter(Boolean);
  if (names.some((n) => KIDS.test(n))) return 'kids';
  if (names.some((n) => TODDLER.test(n))) return 'toddler';
  return '';
};

/**
 * Pre-selects the badge when the chosen product types change: picking a
 * kids type selects Kids, a toddler type Toddler. The admin can change it
 * by hand; that choice stays until the types point somewhere else. The
 * saved choice of an existing product is never changed on load.
 * `selectedTypeIds`: null while the product's own types are still loading.
 */
export const useAgeBadgeSuggestion = (selectedTypeIds, productTypes, setAgeBadge) => {
  const previous = useRef(undefined);
  const key = selectedTypeIds ? [...selectedTypeIds].map(String).sort().join(',') : null;
  useEffect(() => {
    if (key === null || !productTypes?.length) return; // still loading
    const chosen = productTypes.filter((t) => key.split(',').includes(String(t.id)));
    const suggestion = suggestAgeBadge(chosen);
    if (previous.current === undefined) {
      previous.current = suggestion; // as loaded: keep the saved choice
      return;
    }
    if (suggestion !== previous.current) {
      previous.current = suggestion;
      setAgeBadge(suggestion);
    }
  }, [key, productTypes, setAgeBadge]);
};
