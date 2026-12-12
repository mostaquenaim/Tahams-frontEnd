import { useEffect } from 'react';
import Head from 'next/head';
import { apiGet } from '/utils/staticFetch';
import { initGtm } from '/utils/gtm';
import {
  resolveListing,
  selectProducts,
  slugify,
  toCardProduct,
  topTypes,
} from '/utils/catalog';
import FetchProducts from '../../components/Product/FetchProducts';

const SITE_URL = 'https://tahamsbd.com';
const DEFAULT_IMAGE = `${SITE_URL}/cover-photos/10percent.jpg`;

const ShowProductsByCategory = ({ products, title, slug, types, image }) => {
  // Ads land here directly, so GTM can't wait for a visit to the home page.
  useEffect(() => {
    initGtm();
  }, []);

  const pageTitle = `${title} - Tahams`;
  const description =
    types.length > 0
      ? `Shop the ${title} collection at Tahams: ${types.join(', ')} and more. ${products.length} styles, delivered across Bangladesh.`
      : `Shop the ${title} collection at Tahams, delivered across Bangladesh.`;
  // No query string: every utm_* variant of an ad link is the same page.
  const url = `${SITE_URL}/categories/${encodeURIComponent(slug)}`;

  return (
    <div>
      <Head>
        <title>{pageTitle}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={url} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Tahams" />
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={url} />
        <meta property="og:image" content={image || DEFAULT_IMAGE} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={pageTitle} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={image || DEFAULT_IMAGE} />
      </Head>
      {/* key: filters chosen in one category don't carry over to the next */}
      <FetchProducts key={slug} categories={products} title={title} />
    </div>
  );
};

// Category listings are the same for every visitor: cache each one and
// rebuild it in the background at most every 60s. Prices shown here can be
// up to ~60s old.
const CATEGORY_REVALIDATE_SECONDS = 60;

// Don't prebuild anything at build time: each category page is generated on
// its first visit, then served from cache.
export async function getStaticPaths() {
  return { paths: [], fallback: 'blocking' };
}

const fetchByCategory = async (name) => {
  const data = await apiGet(
    `/admin/get-product-by-cat/${encodeURIComponent(name)}`,
  );
  return Array.isArray(data) ? data : [];
};

export async function getStaticProps({ params }) {
  const { catName } = params;

  try {
    const categories = await apiGet('/admin/view-product-categories');
    const listing = resolveListing(
      catName,
      Array.isArray(categories) ? categories : [],
    );

    const lists = await Promise.all(
      (listing ? listing.names : [catName]).map(fetchByCategory),
    );
    const all = lists.flat();
    // Sort the products by their names
    const products = (listing ? selectProducts(listing, all) : all).sort(
      (a, b) => a.name.localeCompare(b.name),
    );

    return {
      props: {
        products: products.map(toCardProduct),
        title: listing?.title ?? catName,
        slug: listing?.slug ?? slugify(catName),
        types: topTypes(products),
        image: /^https?:\/\//.test(listing?.image || '') ? listing.image : null,
        // the moment these prices were worked out (Contexts/PriceClock.js)
        pricedAt: Date.now(),
      },
      revalidate: CATEGORY_REVALIDATE_SECONDS,
    };
  } catch (error) {
    console.error('Error fetching products:', error.message);
    // Throwing keeps the last good copy of this category page online.
    throw error;
  }
}

export default ShowProductsByCategory;
