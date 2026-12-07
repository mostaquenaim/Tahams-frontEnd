// Colours and sizes of a product on the storefront.
//
// The backend (GET /admin/get-product-by-id) sends `colours`: each colour
// with its photos and its sizes ({ variantId, sizeId, size, stock, price }).
// Stock is per colour and size, shared by every product type (Men /
// Women / Bigboss ...). A product type only sells the sizes it lists
// (product.pscs), so the sizes to show are: listed in the chosen type AND
// sold in the chosen colour.
//
// `price` is the size's own price before discount and VAT; null = the
// product's selling price (see utils/pricing.js).

export const productColours = (product) =>
  Array.isArray(product?.colours) ? product.colours : [];

// The product's listing rows in the order the admin entered them (row id).
// The database returns them unordered, and a stock change rewrites rows,
// which would otherwise reshuffle sizes (S M L XL -> L XL M S).
export const pscsInOrder = (product) =>
  [...(product?.pscs || [])].sort((a, b) => (a?.id ?? 0) - (b?.id ?? 0));

// Product types (sub-sub-categories) the product is listed in, in order.
export const listedTypes = (product) => [
  ...new Map(
    pscsInOrder(product)
      .filter((p) => p?.category)
      .map((p) => [p.category.id, p.category]),
  ).values(),
];

// Size ids (null = no size) a product type lists, in the listing's order.
export const listedSizeIds = (product, categoryId) => {
  const ids = [];
  for (const p of pscsInOrder(product)) {
    if (p?.category?.id !== categoryId) continue;
    const id = p.size?.id ?? null;
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
};

/**
 * The sizes a shopper can pick for this colour in this product type:
 * [{ key, sizeId, name, variantId, stock, price }]. A size-less listing
 * next to sized ones only places the product in that type, so it is
 * offered only when the colour sells "no size".
 *
 * Without colour data (an old page or backend) it falls back to the old
 * per-type rows.
 */
export const sizeOptions = (product, colour, categoryId) => {
  const listed = listedSizeIds(product, categoryId);
  if (!colour) {
    // fallback: the old rows of this type
    return pscsInOrder(product)
      .filter((p) => p?.category?.id === categoryId)
      .map((p) => ({
        key: `psc-${p.id}`,
        sizeId: p.size?.id ?? null,
        name: p.size?.name ?? null,
        variantId: undefined,
        stock: Number(p.quantity) || 0,
        price: null,
      }));
  }
  const bySize = new Map((colour.sizes || []).map((s) => [s.sizeId ?? null, s]));
  return listed
    .filter((id) => bySize.has(id))
    .map((id) => {
      const s = bySize.get(id);
      return {
        key: `v-${s.variantId}`,
        sizeId: id,
        name: s.size ?? null,
        variantId: s.variantId,
        stock: Number(s.stock) || 0,
        price: s.price ?? null,
      };
    });
};

// First option with stock, else the first one.
export const defaultOption = (options) =>
  options.find((o) => o.stock > 0) || options[0] || null;

// Same size (by name) if this colour/type has it in stock, else the default.
export const keepOrDefault = (options, sizeName) =>
  options.find((o) => o.name === sizeName && o.stock > 0) ||
  defaultOption(options);

// Units of this colour over every size (for "sold out" swatches).
export const colourStock = (colour) =>
  (colour?.sizes || []).reduce((n, s) => n + (Number(s.stock) || 0), 0);

// Photo file names for the gallery: the colour's own photos if it has any,
// else the product's (featured image first, as before).
export const galleryFiles = (product, colour) => {
  const own = (colour?.pictures || []).map((p) => p.filename).filter(Boolean);
  if (own.length) return own;
  return [
    product?.filename,
    ...(product?.productPictures || []).map((p) => p.filename),
  ].filter(Boolean);
};

// Product types a shopper can buy from: those listing at least one size
// that some colour sells. (A type with only a size-less 0 row just places
// a sized product in that category; there is nothing to pick in it.)
export const sellableTypes = (product) => {
  const types = listedTypes(product);
  const colours = productColours(product);
  if (!colours.length) return types;
  const ok = types.filter((t) =>
    colours.some((c) => sizeOptions(product, c, t.id).length > 0),
  );
  return ok.length ? ok : types;
};

// Units in stock from a list record's rows. Stock is shared, so a size
// listed in two types (Men M, Women M) shows the same units twice: count
// each size once.
export const listStockTotal = (product) => {
  const bySize = new Map();
  for (const p of product?.pscs || []) {
    const id = p?.size?.id ?? null;
    if (!bySize.has(id)) bySize.set(id, Number(p.quantity) || 0);
  }
  return [...bySize.values()].reduce((n, q) => n + q, 0);
};

// The type to start on: the one with the most sizes in stock in this
// colour (the first on a tie), so the page doesn't open on a type that
// sells fewer sizes.
export const typeWithMostInStock = (product, colour, types) => {
  let best = types[0];
  let bestCount = -1;
  for (const t of types) {
    const n = sizeOptions(product, colour, t.id).filter((o) => o.stock > 0).length;
    if (n > bestCount) {
      best = t;
      bestCount = n;
    }
  }
  return best;
};

// Product type label for the shopper: "T-Shirts, Men" (its series and
// gender). When two types would read the same, their own names tell
// them apart: "Bigboss Tees (T-Shirts, Men)".
export const typeLabel = (type, allTypes = []) => {
  const base = (t) => {
    const series = t?.category?.category;
    if (!series?.name) return t?.name || '';
    return series.isGenderVaried
      ? `${series.name}, ${series.isForMen ? 'Men' : 'Women'}`
      : series.name;
  };
  const label = base(type);
  const clash = allTypes.some((t) => t.id !== type.id && base(t) === label);
  return clash && type?.name ? `${type.name} (${label})` : label;
};

// Product cards (lists don't carry the variants, only a summary).
// Several colours: the shopper picks one on the product page, so cards
// link there instead of adding a guessed colour.
export const needsChoice = (item) => Number(item?.colourCount) > 1;

// Card price: the lowest size price when sizes are priced differently
// ("from ৳X"), else the selling price; `now` after the product discount.
export const cardPrice = (item) => {
  const varies =
    item?.priceFrom !== null &&
    item?.priceFrom !== undefined &&
    item.priceFrom !== item.priceTo;
  const base =
    item?.priceFrom !== null && item?.priceFrom !== undefined
      ? Number(item.priceFrom)
      : Number(item?.sellingPrice) || 0;
  const discount = Number(item?.discountPercentage) || 0;
  return { base, varies, now: parseInt((base * (100 - discount)) / 100) };
};
