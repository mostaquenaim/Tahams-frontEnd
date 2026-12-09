// Badges on product photos (top right): "Kids" when one of a product's
// product types, series or categories mentions kids (or Little Star), "Toddler"
// when one mentions toddler. Both when it sells both. Reads
// product.pscs[].category -> .category (category) -> .category (series); a
// card product already carries the result.
//
// (Menu names - groups like "Lumina by Tahams", "Kids - Boys" - are data now,
// managed in the admin panel: see the backend's docs/MENU.md.)
const AGE_BADGES = [
  { label: 'Kids', test: /\bkids?\b|\blittle[\s-]*star\b/i },
  { label: 'Toddler', test: /\btoddlers?\b/i },
];

export const ageBadges = (product) => {
  if (Array.isArray(product?.ageBadges)) return product.ageBadges;
  const names = (product?.pscs || [])
    .flatMap((psc) => [
      psc?.category?.name,
      psc?.category?.category?.name,
      psc?.category?.category?.category?.name,
    ])
    .filter(Boolean);
  return AGE_BADGES.filter(({ test }) => names.some((n) => test.test(n))).map(
    ({ label }) => label,
  );
};
