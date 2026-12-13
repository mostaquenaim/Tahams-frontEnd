// sitemap.xml (pages/sitemap.xml.js): every public page search engines
// should find. Backend docs/SITEMAP.md.
//
//   /                              home
//   /categories/<group slug>       menu groups with series in the menu
//   /categories/<series slug>      series in the menu
//   /products/<name>-<id>          product types in the menu
//   /products/details/<slug>       products with a public page
//
// The addresses are built with the same helpers the menu uses (utils/
// catalog.js), so the sitemap and the menu can't disagree. No <lastmod>:
// the backend's "updated" date changes on every product view, so it would
// be wrong (a wrong date is worse than none).
//
// The production server is small (1 vCPU, 1 GB RAM), so the XML is built at
// most once an hour per server process, and the last good copy keeps being
// served while the API is down.

import { apiGet } from './staticFetch';
import { categoryHref, productTypePath } from './catalog';
import { SITE_URL } from './seo';

export const SITEMAP_TTL_MS = 60 * 60 * 1000; // rebuild at most hourly
export const SITEMAP_RETRY_MS = 5 * 60 * 1000; // after a failure, retry in 5 min

const xmlEscape = (text) =>
  String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

// "/categories/winter 26" -> "/categories/winter%2026": each part of the path
// percent-encoded, as the pages' canonical links write it.
const encodePath = (path) =>
  path
    .split('/')
    .map((part) => encodeURIComponent(decodeURIComponentSafe(part)))
    .join('/');

// A part that is already encoded is decoded first, so it isn't encoded twice.
function decodeURIComponentSafe(part) {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

const isText = (value) => typeof value === 'string' && value.trim() !== '';

/**
 * The site paths to list, home first, each once: menu groups and series,
 * then product types, then products. `entries` is GET /admin/menu's
 * `entries`, `productSlugs` GET /admin/sitemap/products' `products`.
 */
export const sitemapPaths = ({ entries, productSlugs }) => {
  const listings = [];
  const types = [];
  const addSeries = (series) => {
    if (!series || (!isText(series.slug) && !isText(series.name))) return;
    listings.push(categoryHref(series));
    for (const category of series.categories || []) {
      for (const section of category?.sections || []) {
        for (const type of section?.types || []) {
          if (Number.isInteger(type?.id) && type.id > 0) types.push(productTypePath(type));
        }
      }
    }
  };

  for (const entry of entries || []) {
    if (entry?.kind === 'group') {
      const series = (entry.series || []).filter(Boolean);
      // A group page lists its series; an empty group has nothing to show.
      if (isText(entry.slug) && series.length > 0) listings.push(`/categories/${entry.slug}`);
      series.forEach(addSeries);
    } else if (entry?.kind === 'series') {
      addSeries(entry);
    }
  }

  const products = (productSlugs || [])
    .filter(isText)
    .map((slug) => `/products/details/${slug.trim()}`);

  return [...new Set(['/', ...listings, ...types, ...products].map(encodePath))];
};

/** The sitemap XML for these paths (https://www.sitemaps.org/protocol.html). */
export const sitemapXml = (paths) =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...paths.map((path) => `  <url><loc>${xmlEscape(`${SITE_URL}${path}`)}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');

// One copy per server process: { xml, freshUntil }.
let cache = null;
let building = null;

async function buildFromApi() {
  const [menu, products] = await Promise.all([
    apiGet('/admin/menu'),
    apiGet('/admin/sitemap/products'),
  ]);
  // All or nothing: a half-built sitemap would tell search engines that
  // whole parts of the shop are gone.
  if (!Array.isArray(menu?.entries) || !Array.isArray(products?.products)) {
    throw new Error('Unexpected answer from the API');
  }
  return sitemapXml(sitemapPaths({ entries: menu.entries, productSlugs: products.products }));
}

/**
 * The sitemap XML: from the cache while it is fresh; otherwise rebuilt (one
 * build at a time, however many requests arrive). If the rebuild fails, the
 * last good copy is served and the next try waits 5 minutes. Throws only when
 * there has never been a good copy.
 */
export async function getSitemapXml() {
  const now = Date.now();
  if (cache && now < cache.freshUntil) return cache.xml;

  if (!building) {
    building = buildFromApi()
      .then((xml) => {
        cache = { xml, freshUntil: Date.now() + SITEMAP_TTL_MS };
        return xml;
      })
      .finally(() => {
        building = null;
      });
  }

  try {
    return await building;
  } catch (error) {
    if (cache) {
      cache.freshUntil = Date.now() + SITEMAP_RETRY_MS;
      console.error('sitemap.xml: rebuild failed, serving the last good copy:', error.message);
      return cache.xml;
    }
    throw error;
  }
}

// Tests only.
export const resetSitemapCacheForTests = () => {
  cache = null;
  building = null;
};
