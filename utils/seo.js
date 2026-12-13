// Search-engine and share-preview data: page descriptions, canonical
// addresses and JSON-LD (https://schema.org) for Google.
//
// Everything here is plain text worked out from data the page already has:
// no extra API calls, so it can never make a page fail to build. A missing
// value just leaves its field out.

import { unitPrice } from './pricing';
import { colourStock, galleryPhotos, productColours } from './variants';

// The one public address of the shop. Canonical links and JSON-LD must use
// it, whatever host the page was rendered on.
export const SITE_URL = 'https://tahamsbd.com';
export const SITE_NAME = 'Tahams';
export const SITE_LOGO = `${SITE_URL}/logo.png`;

const DESCRIPTION_MAX = 160;

/** Plain text, one space between words, HTML tags removed. */
const plainText = (value) =>
  typeof value === 'string'
    ? value
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    : '';

/**
 * A meta description: the first non-empty text given, cut at a word to at
 * most 160 characters (Google shows about that much).
 */
export const metaDescription = (...candidates) => {
  const text = candidates.map(plainText).find(Boolean) || '';
  if (text.length <= DESCRIPTION_MAX) return text;
  const cut = text.slice(0, DESCRIPTION_MAX - 1);
  const atWord = cut.slice(0, cut.lastIndexOf(' ')) || cut;
  return `${atWord.replace(/[\s,.;:-]+$/, '')}…`;
};

/** Absolute address of an uploaded image (served by the API). */
export const uploadedImageUrl = (filename) =>
  filename ? `${process.env.NEXT_PUBLIC_API}/admin/getimage/${encodeURI(filename)}` : '';

/**
 * JSON for a <script type="application/ld+json">. "<" is escaped so text
 * typed in the admin panel (a product name with "</script>") can't end the
 * script tag early.
 */
export const jsonLd = (data) => JSON.stringify(data).replace(/</g, '\\u003c');

/** The canonical address of a product page (its slug, as the site links it). */
export const productUrl = (product) =>
  product?.productId
    ? `${SITE_URL}/products/details/${encodeURIComponent(product.productId)}`
    : '';

/**
 * Lowest and highest price a shopper pays for this product at `now`, with
 * the shop's own price formula (utils/pricing.js), so Google shows exactly
 * what checkout charges. Sizes with their own price are included.
 */
const priceRange = (product, now) => {
  const overrides = new Set();
  for (const colour of productColours(product)) {
    for (const size of colour.sizes || []) overrides.add(size.price ?? null);
  }
  if (overrides.size === 0) overrides.add(null);
  const prices = [...overrides]
    .map((override) => unitPrice(product, override, now))
    .filter((p) => Number.isFinite(p) && p > 0);
  if (!prices.length) return null;
  return { low: Math.min(...prices), high: Math.max(...prices) };
};

/**
 * In stock if the page lets shoppers buy it: `ifStock` set (the product
 * page's buy buttons go by it) and, with colour data, some size left.
 */
const inStock = (product) => {
  if (product?.ifStock === false || product?.ifStock === 0) return false;
  const colours = productColours(product);
  if (colours.length) return colours.some((c) => colourStock(c) > 0);
  return Boolean(product?.ifStock);
};

/** schema.org Product for a product page; null if there is nothing to say. */
export const productJsonLd = (product, { now, description, url } = {}) => {
  if (!product?.name) return null;

  const images = galleryPhotos(product)
    .slice(0, 6)
    .map((p) => uploadedImageUrl(p.filename))
    .filter(Boolean);

  const data = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: plainText(product.name),
    brand: { '@type': 'Brand', name: SITE_NAME },
  };
  if (description) data.description = description;
  if (images.length) data.image = images;
  if (product.serialNo) data.sku = String(product.serialNo);
  if (url) data.url = url;

  const range = priceRange(product, now);
  if (range) {
    const common = {
      priceCurrency: 'BDT',
      availability: inStock(product)
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: SITE_NAME },
    };
    if (url) common.url = url;
    data.offers =
      range.low === range.high
        ? { '@type': 'Offer', price: range.low, ...common }
        : {
            '@type': 'AggregateOffer',
            lowPrice: range.low,
            highPrice: range.high,
            offerCount: productColours(product).reduce(
              (n, c) => n + (c.sizes || []).length,
              0,
            ) || 1,
            ...common,
          };
  }
  return data;
};

/** schema.org Organization + WebSite for the home page. */
export const siteJsonLd = () => [
  {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    logo: SITE_LOGO,
  },
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: `${SITE_URL}/`,
  },
];
