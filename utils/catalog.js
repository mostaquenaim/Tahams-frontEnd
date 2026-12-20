// Storefront listing URLs (/categories/<slug>): what each one contains, and
// the links the menu uses to reach them. Every slug is data (docs/MENU.md in
// the backend): a series' slug, a menu group's slug, or an old slug kept
// after a rename (aliases), so earlier links keep working.
//
//   /categories/winter-26          a series ("Winter%2026" still works)
//   /categories/men-adults         a series whose name another one shares
//   /categories/lumina-by-tahams   a menu group: all its series ("women" too)
//   /categories/men-toddler        an old slug of "Toddler - Boys"

import { pscsInOrder } from './variants';
import { ageBadges } from './storeLabels';

export const slugify = (name) =>
  String(name ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');

export const categorySlug = (cat) => cat?.slug || slugify(cat?.name);
export const categoryHref = (cat) => `/categories/${categorySlug(cat)}`;

// Product type pages: /products/<name>-<id>, e.g.
// /products/henley-full-sleeve-t-shirt-199. Only the trailing id is read, so
// the bare old form (/products/199) and a link made before a rename still work;
// the page swaps the URL to the current name once it knows it.
export const productTypePath = (type) => {
  const slug = slugify(type?.name);
  return `/products/${slug ? `${slug}-` : ''}${type?.id}`;
};

// "henley-full-sleeve-t-shirt-199" -> "199"; "199" -> "199"; otherwise null.
export const productTypeIdFromParam = (param) => {
  const match = /(?:^|-)(\d+)$/.exec(String(param ?? ''));
  return match ? match[1] : null;
};

// The product type whose page this is, or null on any other page.
// "/products/henley-full-sleeve-t-shirt-199" -> "199", "/products/199" ->
// "199"; "/products/Men", "/products/details/x", "/categories/winter-26" ->
// null (a category slug can end in digits too, so only this route counts).
export const productTypeIdOfPage = (pathname) => {
  const match = /^\/products\/([^/]+)\/?$/.exec(String(pathname ?? ''));
  return match ? productTypeIdFromParam(match[1]) : null;
};

// Product cards call this when opened: the product page then pre-selects
// the type the shopper came from (its "defaultCategoryId" effect). From
// anywhere else it forgets, so an old type is never pre-selected.
export const rememberProductTypeOfPage = () => {
  try {
    const typeId = productTypeIdOfPage(window.location.pathname);
    if (typeId) localStorage.setItem('defaultCategoryId', typeId);
    else localStorage.removeItem('defaultCategoryId');
  } catch {
    // storage blocked: nothing pre-selected, the product page's default
  }
};

// "Winter 26" -> "winter"; null for names that don't end in a year.
const seasonOf = (name) => {
  const match = /^(.+?)\s+(?:20)?\d{2}$/.exec(String(name ?? '').trim());
  return match ? slugify(match[1]) : null;
};

// What a /categories/<param> URL lists, or null if nothing matches.
// `categories` are the series (GET /admin/view-product-categories, each with
// its navGroup). `names` are the series to load; `includes(main, sub)` says
// whether a product's (series, category) pair belongs on the page.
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

  // One series' page title: its name, with its group's in front when
  // another series has the same name ("Men Adults", "Lumina by Tahams Adults").
  const seriesTitle = (cat) => {
    const shared = categories.some(
      (other) => other.id !== cat.id && slugify(other.name) === slugify(cat.name),
    );
    return shared && cat.navGroup?.name ? `${cat.navGroup.name} ${cat.name}` : cat.name;
  };

  // A season collection ("Winter 26") also lists what the gender series
  // keep under a category of that season ("Bigboss > Winter").
  const withSeason = (result, cat) => {
    const season = seasonOf(cat.name);
    if (!season) return result;
    const own = result.includes;
    const seasonal = categories.filter((c) => c.isGenderVaried);
    return {
      ...result,
      names: [...new Set([...result.names, ...seasonal.map((c) => c.name)])],
      includes: (main, sub) =>
        own(main) || (main?.isGenderVaried && slugify(sub?.name) === season),
    };
  };

  const groups = new Map();
  categories.forEach((cat) => {
    if (cat.navGroup) groups.set(cat.navGroup.id, cat.navGroup);
  });
  // A group's page: its series that are in the menu.
  const groupListing = (group) =>
    listing(
      group.name,
      group.slug,
      categories.filter((cat) => cat.navGroup?.id === group.id && !cat.hideInMenu),
    );

  // 1. a series' own slug
  const own = categories.find((cat) => categorySlug(cat) === slug);
  if (own) return withSeason(listing(seriesTitle(own), slug, [own]), own);

  // 2. a menu group
  const group = [...groups.values()].find((g) => g.slug === slug);
  if (group) return groupListing(group);

  // 3. a series name ("/categories/adults" lists every "Adults")
  const named = categories.filter((cat) => slugify(cat.name) === slug);
  if (named.length > 0) return withSeason(listing(named[0].name, slug, named), named[0]);

  // 4. old slugs: a group's ("women"), then series' ("men-toddler")
  const oldGroup = [...groups.values()].find((g) => (g.aliases || []).includes(slug));
  if (oldGroup) return groupListing(oldGroup);
  const old = categories.filter((cat) => (cat.aliases || []).includes(slug));
  if (old.length === 1) return listing(seriesTitle(old[0]), slug, old);
  if (old.length > 1) {
    // an old name both shared ("toddler" -> "Toddler")
    const title = slug.replace(/-/g, ' ').replace(/^\p{L}/u, (c) => c.toUpperCase());
    return listing(title, slug, old);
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

// The shop's "Featured" order on category and product type pages: in stock
// first, then the admin's display priority (higher first), then newest.
// Sorts the API's products, before toCardProduct drops these fields.
export const byDisplayOrder = (a, b) =>
  Number(b.ifStock === true) - Number(a.ifStock === true) ||
  (Number(b.displayPriority) || 0) - (Number(a.displayPriority) || 0) ||
  (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) ||
  b.id - a.id;

// Only what the product grid shows: keeps the page small and internal fields
// (buying price, notes) out of the HTML.
export const toCardProduct = (product) => ({
  id: product.id,
  productId: product.productId,
  name: product.name,
  sellingPrice: product.sellingPrice,
  // the product's own discount and window, and its types' discounts: the
  // card shows the ONE that applies (utils/discounts.js)
  discountPercentage: product.discountPercentage,
  discountStartsAt: product.discountStartsAt ?? null,
  discountEndsAt: product.discountEndsAt ?? null,
  typeDiscounts: Array.isArray(product.typeDiscounts) ? product.typeDiscounts : [],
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
  // "Kids" / "Toddler" photo badges; worked out here because the card's
  // pscs below keep only the product type id
  ageBadges: ageBadges(product),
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
