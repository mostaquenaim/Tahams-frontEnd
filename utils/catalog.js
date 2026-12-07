// Storefront listing URLs (/categories/<slug>): what each one contains, and
// the links the navbar/drawer use to reach them.
//
//   /categories/winter-26   a category ("Winter%2026" still works)
//   /categories/men         every category shown under that gender
//   /categories/men-kids    one gender's half of a category name both share

import { pscsInOrder } from './variants';

export const slugify = (name) =>
  String(name ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');

const belongsToGender = (cat, genderSlug) =>
  Boolean(
    cat.isGenderVaried &&
      ((genderSlug === 'men' && cat.isForMen) ||
        (genderSlug === 'women' && cat.isForWomen)),
  );

// "Kids" etc. exist once for men and once for women, so their links carry the
// gender.
export const categorySlug = (cat) => {
  const slug = slugify(cat.name);
  if (cat.isGenderVaried && cat.isForMen !== cat.isForWomen) {
    return `${cat.isForMen ? 'men' : 'women'}-${slug}`;
  }
  return slug;
};

export const categoryHref = (cat) => `/categories/${categorySlug(cat)}`;
export const genderHref = (gender) => `/categories/${slugify(gender.name)}`;

// "Winter 26" -> "winter"; null for names that don't end in a year.
const seasonOf = (name) => {
  const match = /^(.+?)\s+(?:20)?\d{2}$/.exec(String(name ?? '').trim());
  return match ? slugify(match[1]) : null;
};

// What a /categories/<param> URL lists, or null if nothing matches.
// `names` are the categories to load; `includes(main, sub)` says whether a
// product's (category, sub-category) pair belongs on the page.
export const resolveListing = (param, categories) => {
  const slug = slugify(param);
  if (!slug) return null;

  const listing = (title, listingSlug, cats) => {
    const ids = new Set(cats.map((cat) => cat.id));
    return {
      title,
      slug: listingSlug,
      image: cats.find((cat) => cat.filename)?.filename || null,
      names: [...new Set(cats.map((cat) => cat.name))],
      includes: (main) => ids.has(main?.id),
    };
  };

  const named = categories.filter((cat) => slugify(cat.name) === slug);
  if (named.length > 0) {
    const result = listing(named[0].name, slug, named);

    // A season collection ("Winter 26") also lists what other categories
    // keep under a sub-category of that season ("Bigboss > Winter").
    const season = seasonOf(named[0].name);
    if (!season) return result;
    const own = result.includes;
    const seasonal = categories.filter((cat) => cat.isGenderVaried);
    return {
      ...result,
      names: [...new Set([...result.names, ...seasonal.map((c) => c.name)])],
      includes: (main, sub) =>
        own(main) || (main?.isGenderVaried && slugify(sub?.name) === season),
    };
  }

  for (const gender of ['Men', 'Women']) {
    const genderSlug = slugify(gender);
    const cats = categories.filter((cat) => belongsToGender(cat, genderSlug));
    if (slug === genderSlug && cats.length > 0) {
      return listing(gender, slug, cats);
    }
    const one = cats.filter((cat) => `${genderSlug}-${slugify(cat.name)}` === slug);
    if (one.length > 0) return listing(`${gender} ${one[0].name}`, slug, one);
  }

  return null;
};

// Products on a listing, once each. Sizes outside the listing are dropped, so
// quick add on "Men" can't pick a women's size.
export const selectProducts = (listing, products) => {
  const byId = new Map();
  products.forEach((product) => {
    const pscs = (product.pscs || []).filter((psc) =>
      listing.includes(psc.category?.category?.category, psc.category?.category),
    );
    if (pscs.length === 0) return;
    const seen = byId.get(product.id);
    if (!seen) {
      byId.set(product.id, { ...product, pscs });
      return;
    }
    // The same product loaded through a second category.
    const pscIds = new Set(seen.pscs.map((psc) => psc.id));
    seen.pscs.push(...pscs.filter((psc) => !pscIds.has(psc.id)));
  });
  return [...byId.values()];
};

// Only what the product grid shows: keeps the page small and internal fields
// (buying price, notes) out of the HTML.
export const toCardProduct = (product) => ({
  id: product.id,
  productId: product.productId,
  name: product.name,
  sellingPrice: product.sellingPrice,
  discountPercentage: product.discountPercentage,
  // part of the price shown (utils/pricing.js): without it a card with VAT
  // showed less than the cart charges
  vatPercentage: product.vatPercentage ?? 0,
  ifStock: product.ifStock,
  // the card's "from ৳X" price and "Choose colour" button (utils/variants.js)
  colourCount: product.colourCount ?? 1,
  // every colour it's sold in, for the shop's colour filter
  colourIds: Array.isArray(product.colourIds) ? product.colourIds : [],
  priceFrom: product.priceFrom ?? null,
  priceTo: product.priceTo ?? null,
  thumbImage: product.thumbImage ?? null,
  color: product.color ? { id: product.color.id, name: product.color.name } : null,
  productPictures: (product.productPictures || [])
    .slice(0, 1)
    .map(({ thumb }) => ({ thumb: thumb ?? null })),
  // in entered order (Quick add takes the first size in stock)
  pscs: pscsInOrder(product).map((psc) => ({
    quantity: psc.quantity,
    size: psc.size ? { name: psc.size.name } : null,
    category: psc.category ? { id: psc.category.id } : null,
  })),
});

// The most common product types on a page, for its meta description.
export const topTypes = (products, count = 4) => {
  const totals = new Map();
  products.forEach((product) => {
    new Set((product.pscs || []).map((psc) => psc.category?.name)).forEach(
      (name) => name && totals.set(name, (totals.get(name) || 0) + 1),
    );
  });
  return [...totals]
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([name]) => name);
};
