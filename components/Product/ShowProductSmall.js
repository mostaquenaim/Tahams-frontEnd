import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import toast from 'react-hot-toast';
import { FiShoppingBag } from 'react-icons/fi';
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

// Compact product card for the home page sections. "Buy now" jumps
// straight to checkout when there is only one size (and colour) to buy;
// otherwise it opens the product page to choose.
const ShowProductSmall = ({ item }) => {
  const router = useRouter();
  const shopperEmail = useShopperEmail();
  const [userInfo, setUserInfo] = useState(null);
  const [buying, setBuying] = useState(false);
  const axiosPublic = useAxiosPublic();

  const { ifStock, productId } = item;
  // the ONE discount that applies now (re-drawn when one starts or ends)
  const price = cardPrice(item, usePriceNow());
  // several colours or sizes: pick them on the product page
  const chooseColour = needsChoice(item);
  const choose = chooseColour || needsSizeChoice(item);
  const hasDiscount = price.base > price.now;
  const hoverPhoto = item.productPictures?.[0];
  const detailsHref = `/products/details/${productId}`;
  const canBuy = ifStock && userInfo?.role !== 'admin';

  useEffect(() => {
    setUserInfo(JSON.parse(localStorage.getItem('userInfo')));
  }, []);

  const handleBuyNow = async () => {
    if (!canBuy || buying) return;
    if (choose) {
      rememberCategory();
      router.push(detailsHref);
      return;
    }

    // The first size that is actually in stock. (It used to take the first
    // size even when sold out and add it with quantity 0 - a ৳0 line.)
    const firstSize = pscsInOrder(item).find((psc) => psc.quantity > 0);
    if (!firstSize) {
      toast.error('Sorry, this item is out of stock right now.');
      return;
    }

    setBuying(true);

    try {
      // waits for sign-in to finish loading (see useShopperEmail)
      const customEmail = await shopperEmail();
      if (!customEmail) {
        toast.error(NO_SHOPPER_MESSAGE);
        setBuying(false);
        return;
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
        // only this line is checked out
        buyNow: true,
      });

      if (response.status >= 200 && response.status <= 205) {
        localStorage.setItem('selectedItems', JSON.stringify([response.data]));
        router.push({ pathname: '/buy-now' });
      } else {
        toast.error("Couldn't start checkout. Please try again.");
        setBuying(false);
      }
    } catch (error) {
      console.error('Error:', error);
      const message = error?.response?.data?.message;
      toast.error(
        typeof message === 'string' && message
          ? message
          : "Couldn't start checkout. Please try again.",
      );
      setBuying(false);
    }
  };

  // On a product type page, that type is remembered so the details page can
  // pre-select it (also from /products/<name>-<id> URLs).
  const rememberCategory = rememberProductTypeOfPage;

  return (
    <article className="group flex w-full flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-md">
      <Link
        href={detailsHref}
        onClick={rememberCategory}
        aria-label={`View ${item.name}`}
        // `isolate` keeps the badge's z-index inside this card, so it can't
        // draw over the fixed navbar while scrolling.
        className="relative isolate block aspect-[4/5] w-full overflow-hidden bg-gray-100"
      >
        <img
          src={imageUrl(item.thumbImage ? item.thumbImage : item.filename)}
          alt={item.name}
          loading="lazy"
          className={`absolute inset-0 h-full w-full object-cover transition duration-500 ${
            hoverPhoto
              ? 'group-hover:scale-105 group-hover:opacity-0'
              : 'group-hover:scale-105'
          }`}
        />
        {hoverPhoto && (
          <img
            src={imageUrl(hoverPhoto.thumb ? hoverPhoto.thumb : hoverPhoto.filename)}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full scale-105 object-cover opacity-0 transition duration-500 group-hover:scale-100 group-hover:opacity-100"
          />
        )}

        {hasDiscount && ifStock && (
          <span className="absolute left-2 top-2 z-10 rounded-full bg-black px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
            {price.percent}% off
          </span>
        )}
        {!ifStock && (
          <span className="absolute inset-0 z-20 flex items-center justify-center bg-white/60">
            <span className="rounded-full bg-gray-900 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white">
              Sold out
            </span>
          </span>
        )}
        <AgeBadges product={item} small />
      </Link>

      <div className="flex flex-1 flex-col p-2.5 sm:p-3">
        <h3 className="line-clamp-1 text-xs font-medium text-gray-900 sm:text-sm">
          {item.name}
        </h3>
        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
          <span className="text-sm font-semibold text-gray-900">
            {price.varies && (
              <span className="mr-1 text-[11px] font-normal text-gray-500">from</span>
            )}
            {formatBDT(price.now)}
          </span>
          {hasDiscount && (
            <span className="text-[11px] text-gray-400 line-through">
              {formatBDT(price.base)}
            </span>
          )}
        </p>
        <button
          type="button"
          onClick={handleBuyNow}
          disabled={!canBuy || buying}
          className={`mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
            canBuy
              ? 'bg-black text-white hover:bg-gray-800 active:scale-[0.98] disabled:opacity-60'
              : 'cursor-not-allowed bg-gray-100 text-gray-400'
          }`}
        >
          <FiShoppingBag className="h-3.5 w-3.5" />
          {!ifStock
            ? 'Sold out'
            : choose
            ? chooseColour
              ? 'Choose colour'
              : 'Choose size'
            : buying
            ? 'Please wait...'
            : 'Buy now'}
        </button>
      </div>
    </article>
  );
};

export default ShowProductSmall;
