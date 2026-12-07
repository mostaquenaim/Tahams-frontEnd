// State of the admin product form's colours / sizes / prices / product
// types, and the `variants` JSON the backend reads (POST /admin/products,
// PUT /admin/products/:id; rules in the backend's src/Variants/product-form.ts,
// mirrored in validateVariants so the admin sees problems before saving).
//
// Size keys: a size id as a string, or 'none' for "no size".
//
// state = {
//   sizes:   ['3', '4', ...]            sizes the product comes in, in order
//   prices:  { '5': '1300' }            own price per size ('' = selling price)
//   types:   { [categoryId]: ['3', '4'] } product types and the sizes each sells
//                                        ([] = listed there without sizes)
//   colours: [{ key, id?, colorId: '' | '12', stock: { '3': '5' }, before: { '3': 5 },
//               files: File[], pictures: [{ id, filename, thumb }] }]
// }
// A colour's stock cell left empty = the colour doesn't come in that size;
// '0' = it does, sold out.

import { pscsInOrder } from './variants';
import { sortSizes } from './sizeOrder';

export const NO_SIZE = 'none';

let nextKey = 1;
export const newColour = (colorId = '') => ({
  key: `c${nextKey++}`,
  colorId: colorId === null || colorId === undefined ? '' : String(colorId),
  stock: {},
  before: {},
  files: [],
  pictures: [],
});

export const emptyVariantState = () => ({
  sizes: [],
  prices: {},
  types: {},
  colours: [newColour()],
});

const keyOf = (sizeId) =>
  sizeId === null || sizeId === undefined ? NO_SIZE : String(sizeId);
const idOf = (key) => (key === NO_SIZE ? null : Number(key));

/**
 * Form state from GET /admin/get-product-by-id (edit, or "duplicate" with
 * `forCopy`: no row ids, no stock-before, no photos).
 * `allSizes` = every size (GET sizes), for the order.
 */
export function variantStateFromProduct(product, allSizes = [], { forCopy = false } = {}) {
  // XS S M L XL 2XL ... (utils/sizeOrder.js), not creation order
  const order = new Map(sortSizes(allSizes).map((s, i) => [String(s.id), i]));
  const rank = (k) => (k === NO_SIZE ? -1 : order.get(k) ?? 1e6 + Number(k));

  const colours = (product?.colours || []).map((c) => {
    const colour = newColour(c.colorId);
    if (!forCopy) {
      colour.id = c.id;
      colour.pictures = c.pictures || [];
    }
    for (const s of c.sizes || []) {
      const k = keyOf(s.sizeId);
      colour.stock[k] = String(forCopy ? 0 : s.stock ?? 0);
      if (!forCopy) colour.before[k] = Number(s.stock) || 0;
    }
    return colour;
  });

  const sizeSet = new Set(colours.flatMap((c) => Object.keys(c.stock)));
  const sizes = [...sizeSet].sort((a, b) => rank(a) - rank(b));
  const sized = sizes.some((k) => k !== NO_SIZE);

  const prices = {};
  for (const p of product?.sizePrices || []) {
    if (p.price !== null && p.price !== undefined) prices[keyOf(p.sizeId)] = String(p.price);
  }

  const types = {};
  for (const psc of pscsInOrder(product)) {
    const cat = psc?.category?.id;
    if (!cat) continue;
    types[cat] = types[cat] || [];
    const k = keyOf(psc.size?.id);
    // a size-less row of a sized product only lists it there
    if (k === NO_SIZE && sized) continue;
    if (!types[cat].includes(k)) types[cat].push(k);
  }
  for (const cat of Object.keys(types)) types[cat].sort((a, b) => rank(a) - rank(b));

  return {
    sizes,
    prices,
    types,
    colours: colours.length ? colours : [newColour(product?.color?.id)],
  };
}

const WHOLE = /^\d+$/;

/** Problems to show before saving ([] = fine). */
export function validateVariants(state, sizeName = (k) => k) {
  const errors = [];
  const label = (k) => (k === NO_SIZE ? 'No size' : sizeName(k));
  if (state.sizes.length === 0) {
    errors.push('Choose the sizes the product comes in (or "No size").');
  }
  if (state.sizes.includes(NO_SIZE) && state.sizes.length > 1) {
    errors.push('"No size" can\'t be mixed with real sizes.');
  }
  const typeKeys = Object.values(state.types).flat();
  for (const k of state.sizes) {
    if (k !== NO_SIZE && Object.keys(state.types).length && !typeKeys.includes(k)) {
      errors.push(`Size ${label(k)}: tick it in at least one product type.`);
    }
  }
  if (Object.keys(state.types).length === 0) {
    errors.push('Select at least one product type.');
  }
  if (state.colours.length === 0) errors.push('Add at least one colour.');
  const picked = state.colours.map((c) => c.colorId);
  if (state.colours.length > 1 && picked.includes('')) {
    errors.push('Pick a colour for every colour row (or keep only one row without a colour).');
  }
  if (new Set(picked).size !== picked.length) {
    errors.push('The same colour is added twice.');
  }
  for (const c of state.colours) {
    const cells = state.sizes.filter((k) => (c.stock[k] ?? '') !== '');
    if (cells.length === 0) {
      errors.push('Every colour needs stock for at least one size (0 is fine).');
      break;
    }
    if (cells.some((k) => !WHOLE.test(String(c.stock[k]).trim()))) {
      errors.push('Stock must be a whole number, 0 or more.');
      break;
    }
  }
  for (const k of state.sizes) {
    if (!state.colours.some((c) => (c.stock[k] ?? '') !== '')) {
      errors.push(`Size ${label(k)}: no colour has it. Enter its stock in a colour, or remove the size.`);
    }
    const price = String(state.prices[k] ?? '').trim();
    if (price !== '' && (!WHOLE.test(price) || Number(price) < 1)) {
      errors.push(`Size ${label(k)}: the price must be a whole number of at least 1 (or empty).`);
    }
  }
  return errors;
}

/** The `variants` field for the backend. */
export function variantPayload(state) {
  // Nothing ticked = listed there without a size (the backend reads [] as
  // "no size"; for a sized product that only places it in the category).
  const types = Object.entries(state.types).map(([categoryId, keys]) => ({
    categoryId: Number(categoryId),
    sizeIds: keys.filter((k) => k !== NO_SIZE && state.sizes.includes(k)).map(idOf),
  }));
  const colours = state.colours.map((c) => {
    const sizes = state.sizes
      .filter((k) => (c.stock[k] ?? '') !== '')
      .map((k) => ({
        sizeId: idOf(k),
        stock: Number(c.stock[k]),
        ...(c.id && c.before[k] !== undefined ? { stockBefore: c.before[k] } : {}),
      }));
    return {
      ...(c.id ? { id: c.id } : {}),
      colorId: c.colorId === '' ? null : Number(c.colorId),
      sizes,
    };
  });
  const sizePrices = state.sizes
    .filter((k) => String(state.prices[k] ?? '').trim() !== '')
    .map((k) => ({ sizeId: idOf(k), price: Number(state.prices[k]) }));
  return { types, colours, sizePrices };
}

/** Units over every colour and size (for the summary line). */
export const totalStock = (state) =>
  state.colours.reduce(
    (n, c) =>
      n +
      state.sizes.reduce((m, k) => m + (WHOLE.test(String(c.stock[k] ?? '')) ? Number(c.stock[k]) : 0), 0),
    0,
  );
