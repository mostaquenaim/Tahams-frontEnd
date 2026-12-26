import { useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import Link from 'next/link';
import { FiArrowLeft, FiInfo } from 'react-icons/fi';
import BuyingAddress from '../../components/Cart/BuyingAddress';
import FinalCart from '../../components/Cart/FinalCart';
import { AuthContext } from '../../Contexts/Auth/AuthProvider';
import useAxiosPublic from '../../Hooks/useAxiosPublic';
import { getGuestCustomerInfo } from '../../utils/guestCustomer';
import { cartAuthHeaders } from '../../utils/cartAuth';
import { fetchRegions } from '../../utils/regions';
import { isBuildPhase } from '../../utils/staticFetch';
import { deliveryFeeFor } from '../../utils/deliveryFee';
import { cartItems, trackShopEvent } from '../../utils/ga4';

const readSelectedItems = () => {
  try {
    const items = JSON.parse(localStorage.getItem('selectedItems'));
    return Array.isArray(items) ? items : [];
  } catch (error) {
    return [];
  }
};

const isPrintedProduct = (item) => {
  const name = item?.ProductName || item?.product?.name || '';
  const words = name.trim().split(/\s+/);
  return words.includes('Printed') || words.includes('printed');
};

const BuyNow = ({ regions }) => {
  const router = useRouter();
  const axiosPublic = useAxiosPublic();
  const { user, backendEmail, loading: authLoading } = useContext(AuthContext);

  // null while we work out which items are actually still purchasable.
  const [items, setItems] = useState(null);
  const [droppedCount, setDroppedCount] = useState(0);
  // null until the customer has picked a delivery area.
  const [deliveryFee, setDeliveryFee] = useState(null);
  const [isOutsideDhaka, setIsOutsideDhaka] = useState(false);
  // Bumped when checkout says prices changed: loads the items again (the
  // form stays as filled in).
  const [reloadKey, setReloadKey] = useState(0);
  const checkoutTracked = useRef(false);

  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;

    const load = async () => {
      const stored = readSelectedItems();
      if (stored.length === 0) {
        router.replace('/MyCart');
        return;
      }

      // Re-check against the server: the stored copy can be stale (prices
      // changed, or the order was already placed and the customer came back).
      let fresh = stored;
      try {
        const email = user?.email || backendEmail || getGuestCustomerInfo().email;
        const res = await axiosPublic.get(
          `/admin/get-all-carts?email=${encodeURIComponent(email)}`,
          { headers: await cartAuthHeaders(user, email) },
        );
        const available = res.data.filter((item) => !item.isBought);
        fresh = stored
          .map((item) => available.find((cart) => cart.id === item.id))
          .filter(Boolean);
      } catch (error) {
        // Offline hiccup: fall back to what we have rather than blocking checkout.
        console.error('Could not refresh cart:', error);
      }

      if (cancelled) return;

      if (fresh.length === 0) {
        localStorage.removeItem('selectedItems');
        router.replace('/MyCart');
        return;
      }

      setDroppedCount(stored.length - fresh.length);
      localStorage.setItem('selectedItems', JSON.stringify(fresh));
      setItems(fresh);
      // GA4 "begin_checkout": once per visit to this page (not again when
      // the items reload), for the items actually being checked out.
      if (!checkoutTracked.current) {
        checkoutTracked.current = true;
        trackShopEvent('begin_checkout', () => cartItems(fresh));
      }
    };

    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.email, backendEmail, reloadKey]);

  return (
    <>
      <Head>
        <title>Checkout - Tahams</title>
      </Head>
      <div className="min-h-screen pb-16 pt-40 lg:pt-56">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-6">
            <Link
              href="/MyCart"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 transition hover:text-black"
            >
              <FiArrowLeft className="h-4 w-4" />
              Back to cart
            </Link>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">Checkout</h1>
          </div>

          {items === null ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-5" aria-busy="true">
              <div className="h-96 animate-pulse rounded-2xl bg-gray-100 lg:col-span-3" />
              <div className="h-72 animate-pulse rounded-2xl bg-gray-100 lg:col-span-2" />
            </div>
          ) : (
            // grid-cols-1 keeps the column at screen width on phones (see
            // MyCart): otherwise long product names widen the whole page.
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
              <div className="order-2 min-w-0 lg:order-1 lg:col-span-3">
                <BuyingAddress
                  regions={regions}
                  items={items}
                  deliveryFee={deliveryFee}
                  onDeliveryFeeChange={setDeliveryFee}
                  onOutsideDhakaChange={setIsOutsideDhaka}
                  deliveryFeeFor={deliveryFeeFor}
                  onPricesChanged={() => setReloadKey((k) => k + 1)}
                />
              </div>
              <div className="order-1 min-w-0 lg:sticky lg:top-44 lg:order-2 lg:col-span-2">
                <FinalCart
                  items={items}
                  deliveryFee={deliveryFee}
                  droppedCount={droppedCount}
                />

                {(() => {
                  const hasPrinted = items.some(isPrintedProduct);
                  const advanceMessage = hasPrinted
                    ? 'To confirm your printed product order, you need to pay 50% in advance. We will confirm  your payment during office hours.'
                    : isOutsideDhaka
                      ? 'An advance payment of ৳150 is required for delivery outside Dhaka. Your order payment will be confirmed during office hours.'
                      : null;

                  if (!advanceMessage) return null;

                  return (
                    <div
                      role="status"
                      className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900 shadow-sm"
                    >
                      <FiInfo className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                      <p>{advanceMessage}</p>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default BuyNow;

// Used only if the location service is unreachable, so checkout still works.
const FALLBACK_REGIONS = [
  'Dhaka',
  'Chattogram',
  'Rajshahi',
  'Khulna',
  'Barishal',
  'Sylhet',
  'Rangpur',
  'Mymensingh',
].map((name) => ({ id: name, name }));

// The region list is the same for everyone and rarely changes: build the
// page once and refresh it in the background at most once a day. The cart
// items come from localStorage in the browser, so nothing here is per-user.
const REGIONS_REVALIDATE_SECONDS = 86400;

export async function getStaticProps() {
  try {
    const regions = await fetchRegions();
    return { props: { regions }, revalidate: REGIONS_REVALIDATE_SECONDS };
  } catch (error) {
    console.error('Could not load regions:', error.message);
    // Outside the build, throwing keeps the last good region list online
    // instead of caching the short fallback list for a whole day.
    if (!isBuildPhase()) throw error;
    return { props: { regions: FALLBACK_REGIONS }, revalidate: 300 };
  }
}
