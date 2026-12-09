// Names the storefront shows for the catalogue's genders and kids' lines.
// The database keeps its own names ("Men", "Women", "Tahams Little Star",
// "Toddler"); only what shoppers read changes here.
//
//   Women                    -> "Lumina by Tahams"
//   Tahams Little Star/Kids  -> "Kids - Boys" / "Kids - Girls"   } own menu,
//   Toddler                  -> "Toddler - Boys" / "Toddler - Girls" } "Tahams Little Star"

const normalize = (name) =>
  String(name ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');

const GENDER_LABELS = { women: 'Lumina by Tahams' };

// "Women" -> "Lumina by Tahams"; "Men" stays "Men".
export const genderLabel = (name) => GENDER_LABELS[normalize(name)] || name;

export const LITTLE_STAR = {
  name: 'Tahams Little Star',
  slug: 'tahams-little-star',
};

// Category name -> the line it is in Tahams Little Star, in menu order. The
// kids' category is called "Tahams Little Star" today; "Kids" is accepted
// too, so renaming it in admin doesn't break the menu.
const LITTLE_STAR_LINES = [
  { names: ['tahams-little-star', 'kids'], label: 'Kids' },
  { names: ['toddler'], label: 'Toddler' },
];

const lineIndex = (cat) =>
  LITTLE_STAR_LINES.findIndex((line) => line.names.includes(normalize(cat?.name)));

// A boys' or girls' kids category: shown under Tahams Little Star, not
// under Men / Lumina by Tahams.
export const isLittleStar = (cat) => Boolean(cat?.isGenderVaried) && lineIndex(cat) >= 0;

const boysOrGirls = (cat) =>
  cat.isForMen && !cat.isForWomen
    ? 'Boys'
    : cat.isForWomen && !cat.isForMen
      ? 'Girls'
      : null;

// "Kids - Boys"
export const littleStarLabel = (cat) => {
  const line = LITTLE_STAR_LINES[lineIndex(cat)]?.label || cat.name;
  const who = boysOrGirls(cat);
  return who ? `${line} - ${who}` : line;
};

// Badges on product photos (top right): "Kids" when one of a product's
// product types, series or categories mentions kids (the kids category is
// called "Tahams Little Star"), "Toddler" when one mentions toddler. Both
// when it sells both. Reads product.pscs[].category -> .category (series)
// -> .category (category); a card product already carries the result.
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

// Kids before Toddler, boys before girls.
export const littleStarOrder = (a, b) =>
  lineIndex(a) - lineIndex(b) || (a.isForMen ? 0 : 1) - (b.isForMen ? 0 : 1);
