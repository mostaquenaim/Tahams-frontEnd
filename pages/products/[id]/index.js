import Head from 'next/head';
import FetchProducts from '../../../components/Product/FetchProducts';
import { useEffect } from 'react';
import useLoadProductsByCat from '/Hooks/useLoadProductsByCat';
import useLoadProductName from '/Hooks/useLoadProductName';
import { useRouter } from 'next/router';
import Custom404 from '/pages/404';
import { productTypeIdFromParam, productTypePath } from '/utils/catalog';

const safeDecode = (value) => {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
};

// A product type's products: /products/<name>-<id> (see productTypePath).
// Old links (/products/199) and links made before a rename still open here;
// once the name is known the address bar is swapped to the current URL.
const Product = () => {
    const router = useRouter();
    const id = productTypeIdFromParam(router.query.id);

    const [productsByCat, isPending] = useLoadProductsByCat(id);
    const [productType] = useLoadProductName(id);
    const found = productType && String(productType.id) === id;
    const name = found ? productType.name : '';

    useEffect(() => {
        if (!router.isReady || !found || !name) return;
        const [current] = router.asPath.split(/[?#]/);
        const wanted = productTypePath(productType);
        if (safeDecode(current) === safeDecode(wanted)) return;
        // Keep any ?query / #hash (ad tracking, etc.).
        const rest = router.asPath.slice(current.length);
        router.replace(wanted + rest, undefined, { shallow: true, scroll: false });
    }, [router, found, name, productType]);

    if (router.isReady && !id) return <Custom404 />;

    return (
        <>
            <Head>
                <title>{name ? `${name} - Tahams` : 'Tahams'}</title>
            </Head>
            <FetchProducts
                key={id}
                categories={productsByCat}
                isLoading={isPending}
                title={name}
            />
        </>
    );
};

export default Product;
