import { useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import toast from 'react-hot-toast';
import { FiShoppingBag } from 'react-icons/fi';
import { AuthContext } from '/Contexts/Auth/AuthProvider';
import useAxiosPublic from '../../Hooks/useAxiosPublic';
import useShopperEmail, { NO_SHOPPER_MESSAGE } from '../../Hooks/useShopperEmail';
import { formatBDT } from '../../utils/pricing';
import { rememberProductTypeOfPage } from '../../utils/catalog';
import { usePriceNow } from '../../Contexts/PriceClock';
import {
  cardPrice,
  needsChoice,
  needsSizeChoice,
  pscsInOrder,
} from '../../utils/variants';
import { imageUrl } from '../Storefront/StorefrontUI';
import AgeBadges from './AgeBadges';

const ShowProduct = ({ item }) => {
  const { setShowGotoCart } = useContext(AuthContext);
  const shopperEmail = useShopperEmail();
  const [userInfo, setUserInfo] = useState(null);
  const [isAddedToCart, setIsAddedToCart] = useState(false);
  const axiosPublic = useAxiosPublic();
  const router = useRouter();

  const {
    ifStock,
    productId,
    name,
    thumbImage,
    productPictures,
  } = item;
  // the ONE discount that applies now (re-drawn when one starts or ends)
  const price = cardPrice(item, usePriceNow());
  // several colours or sizes: pick them on the product page
  const chooseColour = needsChoice(item);
  const choose = chooseColour || needsSizeChoice(item);
  const hasDiscount = price.base > price.now;
  const hoverThumb = productPictures?.[0]?.thumb;
  const detailsHref = `/products/details/${productId}`;

  useEffect(() => {
    setUserInfo(JSON.parse(localStorage.getItem('userInfo')));
  }, []);

  const handleAddToCart = async (e) => {
    e.stopPropagation();
    if (choose) {
      rememberCategory();
      router.push(detailsHref);
      return;
    }
    // Quick add uses the first size that is actually in stock. (It used to
    // take the first size even when sold out and add it with quantity 0.)
    const firstSize = pscsInOrder(item).find((psc) => psc.quantity > 0);
    if (!firstSize) {
      toast.error('Sorry, this item is out of stock right now.');
      return;
    }

    setIsAddedToCart(true);

    try {
      // waits for sign-in to finish loading (see useShopperEmail)
      const customEmail = await shopperEmail();
      if (!customEmail) {
        toast.error(NO_SHOPPER_MESSAGE);
        return; // finally resets the button
      }
      const response = await axiosPublic.post('/admin/add-to-cart', {
        productId,
        // null for a product without sizes: the backend then uses its
        // size-less stock row.
        size: firstSize.size?.name ?? null,
        category: firstSize.category?.id,
        Quantity: 1,
        colorId: item.color?.id,
        customerEmail: customEmail,
      });

      if (response.status >= 200 && response.status <= 205) {
        toast.success(
          firstSize.size?.name
            ? `Added to cart (size ${firstSize.size.name})`
            : 'Added to cart',
        );
        // Only after a successful add; a new value restarts the bar's timer.
        setShowGotoCart(Date.now());
      }
    } catch (error) {
      // e.g. "Your cart already has all 3 left in this size."
      const message = error?.response?.data?.message;
      toast.error(
        typeof message === 'string' && message
          ? message
          : "Couldn't add that to your cart. Please try again.",
      );
    } finally {
      setTimeout(() => setIsAddedToCart(false), 700);
    }
  };

  // On a product type page, that type is remembered so the details page can
  // pre-select it (also from /products/<name>-<id> URLs).
  const rememberCategory = rememberProductTypeOfPage;

  const canAdd = ifStock && userInfo?.role !== 'admin';

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg">
      <Link
        href={detailsHref}
        onClick={rememberCategory}
        aria-label={`View ${name}`}
        // `isolate` keeps the badge's z-index inside this card, so it can't
        // draw over the fixed navbar while scrolling.
        className="relative isolate block aspect-[3/4] w-full overflow-hidden bg-gray-100"
      >
        <img
          src={imageUrl(thumbImage)}
          alt={name}
          loading="lazy"
          className={`absolute inset-0 h-full w-full object-cover transition duration-700 ease-out ${
            hoverThumb
              ? 'group-hover:scale-105 group-hover:opacity-0'
              : 'group-hover:scale-105'
          }`}
        />
        {hoverThumb && (
          <img
            src={imageUrl(hoverThumb)}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full scale-105 object-cover opacity-0 transition duration-700 ease-out group-hover:scale-100 group-hover:opacity-100"
          />
        )}

        {hasDiscount && ifStock && (
          <span className="absolute left-3 top-3 z-10 rounded-full bg-black px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white">
            {price.percent}% off
          </span>
        )}

        {!ifStock && (
          <span className="absolute inset-0 z-20 flex items-center justify-center bg-white/60">
            <span className="rounded-full bg-gray-900 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-white">
              Sold out
            </span>
          </span>
        )}
        <AgeBadges product={item} />
      </Link>

      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <h2 className="line-clamp-1 text-sm font-medium text-gray-900 sm:text-base">
          <Link href={detailsHref} onClick={rememberCategory} className="hover:underline">
            {name}
          </Link>
        </h2>

        <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
          <span className="text-base font-semibold text-gray-900 sm:text-lg">
            {price.varies && (
              <span className="mr-1 text-xs font-normal text-gray-500">from</span>
            )}
            {formatBDT(price.now)}
          </span>
          {hasDiscount && (
            <span className="text-xs text-gray-400 line-through">
              {formatBDT(price.base)}
            </span>
          )}
        </p>

        <button
          type="button"
          onClick={handleAddToCart}
          disabled={isAddedToCart || !canAdd}
          className={`mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold transition sm:text-sm ${
            canAdd
              ? 'bg-black text-white hover:bg-gray-800 active:scale-[0.98] disabled:opacity-60'
              : 'cursor-not-allowed bg-gray-100 text-gray-400'
          }`}
        >
          <FiShoppingBag className="h-4 w-4" />
          {!ifStock
            ? 'Sold out'
            : choose
            ? chooseColour
              ? 'Choose colour'
              : 'Choose size'
            : isAddedToCart
            ? 'Adding...'
            : 'Quick add'}
        </button>
      </div>
    </article>
  );
};

export default ShowProduct;
