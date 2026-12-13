import Head from 'next/head';
import { useEffect } from 'react';
import { useRouter } from 'next/router';
import FetchProducts from '../../../components/Product/FetchProducts';
import { apiGet } from '/utils/staticFetch';
import { productTypeIdFromParam, productTypePath, toCardProduct } from '/utils/catalog';
import { SITE_URL, metaDescription, uploadedImageUrl } from '/utils/seo';

const DEFAULT_IMAGE = `${SITE_URL}/cover-photos/10percent.jpg`;
// Largest id Postgres' integer column holds: a bigger one would make the
// API fail with a 500 instead of finding nothing.
const MAX_ID = 2147483647;

const safeDecode = (value) => {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
};

// A product type's products: /products/<name>-<id> (see productTypePath).
// ISR, like the category pages: never server-render a public page on every
// request, the 1 GB server can't take it.
// Old links (/products/199) and links made before a rename still open here
// (the id at the end is what counts); the address bar is then swapped to the
// current URL, keeping any ?query / #hash, and the canonical tag points
// search engines at it.
const ProductTypePage = ({ type, products, series }) => {
    const router = useRouter();
    const path = productTypePath(type);

    useEffect(() => {
        if (!router.isReady) return;
        const [current] = router.asPath.split(/[?#]/);
        if (safeDecode(current) === safeDecode(path)) return;
        // Keep any ?query / #hash (ad tracking, etc.).
        const rest = router.asPath.slice(current.length);
        router.replace(path + rest, undefined, { shallow: true, scroll: false });
    }, [router, path]);

    const pageTitle = `${type.name} - Tahams`;
    const where = series ? `${type.name} (${series})` : type.name;
    const description = metaDescription(
        products.length > 0
            ? `Shop ${where} at Tahams: ${products.length} ${
                  products.length === 1 ? 'style' : 'styles'
              }, delivered across Bangladesh.`
            : `Shop ${where} at Tahams, delivered across Bangladesh.`,
    );
    // No query string: every utm_* variant of an ad link is the same page.
    const url = `${SITE_URL}/products/${encodeURIComponent(path.slice('/products/'.length))}`;
    // share picture: the type's own (when it is a full URL), else the first
    // product's photo
    const image = /^https?:\/\//.test(type.filename || '')
        ? type.filename
        : uploadedImageUrl(products.find((p) => p.thumbImage)?.thumbImage) || DEFAULT_IMAGE;

    return (
        <>
            <Head>
                <title>{pageTitle}</title>
                <meta name="description" content={description} />
                <link rel="canonical" href={url} />
                {/* switched off in the admin panel: still opens, kept out of Google */}
                {type.isDisabled && <meta name="robots" content="noindex" />}
                <meta property="og:type" content="website" />
                <meta property="og:site_name" content="Tahams" />
                <meta property="og:title" content={pageTitle} />
                <meta property="og:description" content={description} />
                <meta property="og:url" content={url} />
                <meta property="og:image" content={image} />
                <meta name="twitter:card" content="summary_large_image" />
                <meta name="twitter:title" content={pageTitle} />
                <meta name="twitter:description" content={description} />
                <meta name="twitter:image" content={image} />
            </Head>
            {/* key: filters chosen on one type don't carry over to the next */}
            <FetchProducts key={type.id} categories={products} title={type.name} />
        </>
    );
};

// Same for every visitor: each type page is cached and rebuilt in the
// background at most every 60s (prices shown can be up to ~60s old; cart
// and checkout always use live prices).
const TYPE_REVALIDATE_SECONDS = 60;

// Nothing is prebuilt: each type page is generated on its first visit (or
// by scripts/warm-cache.sh), then served from cache.
export async function getStaticPaths() {
    return { paths: [], fallback: 'blocking' };
}

export async function getStaticProps({ params }) {
    const param = productTypeIdFromParam(params?.id);
    const numeric = param === null ? NaN : Number(param);
    if (!Number.isSafeInteger(numeric) || numeric < 1 || numeric > MAX_ID) {
        return { notFound: true, revalidate: TYPE_REVALIDATE_SECONDS };
    }
    const id = String(numeric); // "0199" -> "199"

    try {
        const [type, list] = await Promise.all([
            apiGet(`/admin/get-sub-sub-cat-by-id/${id}`),
            apiGet(`/admin/get-product-by-sub-sub-cat/${id}`),
        ]);

        // An unknown id answers 200 with an empty body.
        if (!type || typeof type !== 'object' || String(type.id) !== id) {
            return { notFound: true, revalidate: TYPE_REVALIDATE_SECONDS };
        }
        if (!Array.isArray(list)) {
            throw new Error(`products of type ${id}: not a list`);
        }

        // The API's own order (the shop's "Featured" order), as before.
        const products = list.map(toCardProduct);
        const series =
            list
                .flatMap((product) => product.pscs || [])
                .find((psc) => String(psc?.category?.id) === id)?.category?.category?.category
                ?.name || null;

        return {
            props: {
                type: {
                    id: type.id,
                    name: String(type.name ?? ''),
                    filename: type.filename || null,
                    isDisabled: type.isDisabled === true,
                },
                products,
                series,
                // the moment these prices were worked out (Contexts/PriceClock.js)
                pricedAt: Date.now(),
            },
            revalidate: TYPE_REVALIDATE_SECONDS,
        };
    } catch (error) {
        console.error(`Error fetching product type ${id}:`, error.message);
        // Throwing keeps the last good copy of this page online.
        throw error;
    }
}

export default ProductTypePage;
