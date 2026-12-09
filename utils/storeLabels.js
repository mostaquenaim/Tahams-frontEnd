import { useEffect, useRef } from 'react';

// "Kids" / "Toddler" badge on product photos (top right). It is the
// product's own setting, product.ageBadge: 'kids', 'toddler' or null,
// chosen on the add / edit product form (backend src/Admin/age-badge).
// A card product already carries the result (`ageBadges`).
//
// (Menu names - groups, series, labels - are data, managed in the admin
// panel: see the backend's docs/MENU.md.)

export const AGE_BADGE_OPTIONS = [
  { value: '', label: 'None' },
  { value: 'kids', label: 'Kids' },
  { value: 'toddler', label: 'Toddler' },
];

const LABELS = { kids: 'Kids', toddler: 'Toddler' };

export const ageBadges = (product) => {
  if (Array.isArray(product?.ageBadges)) return product.ageBadges;
  const label = LABELS[product?.ageBadge];
  return label ? [label] : [];
};

// The form's pre-selection only: the badge the chosen product types' names
// point to ("Kids", "Kids - Boys" -> kids; "Toddler" -> toddler; kids wins
// when both). `types` are product types with category.category loaded.
const KIDS = /\bkids?\b/i;
const TODDLER = /\btoddlers?\b/i;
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
