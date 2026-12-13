import '../styles/globals.css';
import '/styles/custom.css';
import '/styles/navStyle.css';
import { useContext, useEffect, useState } from 'react';
import AOS from 'aos';
import 'aos/dist/aos.css';
import AuthProvider from '/Contexts/Auth/AuthProvider';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { useRouter } from 'next/router';
import AdminCheck from '../components/Auth/AdminCheck';
import CustomerCheck from '../components/Auth/CustomerCheck';
import CountProvider from '../Contexts/CountProvider';
import Head from 'next/head';
import CustomizationOrderCountProvider from '/Contexts/CustomizationOrderCountProvider';
import AdminDrawerProvider from '/Contexts/AdminDrawerProvider';
import { PriceClockProvider } from '/Contexts/PriceClock';
import { initGtm } from '/utils/gtm';
import { Montserrat } from 'next/font/google';

const montserrat = Montserrat({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
});

export default function App({ Component, pageProps }) {
  // One client per App instance, never one per module: a module-level client
  // lives for the whole Node server process, so every visitor's server render
  // shared one cache. react-query ignores `initialData` once a key is cached,
  // so the server rendered an earlier request's product list while the
  // browser rendered this request's fresh getServerSideProps data - a
  // hydration mismatch whenever the two lists differed.
  const [queryClient] = useState(() => new QueryClient());

  useEffect(() => {
    AOS.init();
  }, []);

  // The mouse wheel never changes a number box: over a focused one the
  // browser steps the value (a price dropped by a taka while scrolling the
  // page). Letting go of the box stops that; the page scrolls as normal.
  // Arrow keys likewise: numbers are typed.
  useEffect(() => {
    const isNumberBox = (el) =>
      el instanceof HTMLInputElement && el.type === 'number';
    const onWheel = (e) => {
      if (isNumberBox(e.target) && document.activeElement === e.target) {
        e.target.blur();
      }
    };
    const onKeyDown = (e) => {
      if (isNumberBox(e.target) && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
      }
    };
    document.addEventListener('wheel', onWheel, { passive: true });
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('wheel', onWheel);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const router = useRouter();
  const isAdminRoute = router.pathname.startsWith('/admin');
  const isAdminAdd = router.pathname.startsWith('/admin/add');

  // Google Tag Manager on every storefront page, whichever one a visitor
  // lands on (Facebook posts and ads link straight to product and type
  // pages). Not on admin pages. Starts once per visit (utils/gtm.js); events
  // pushed before it loads wait in window.dataLayer and are sent then.
  useEffect(() => {
    if (!isAdminRoute) initGtm();
  }, [isAdminRoute]);

  return (
    <div className={montserrat.className}>
      <AuthProvider>
        <CountProvider>
          <CustomizationOrderCountProvider>
            <Head>
              <link rel="icon" href="/favicon.ico" />
              {isAdminAdd ? (
                <title>Admin - Add</title>
              ) : isAdminRoute ? (
                <title>Admin Dashboard</title>
              ) : (
                <title>Tahams - The Unique Way of Life </title>
              )}
            </Head>

            <QueryClientProvider client={queryClient}>
              {/* Prices by the server's clock (Contexts/PriceClock.js). */}
              <PriceClockProvider pricedAt={pageProps?.pricedAt}>
              {isAdminRoute ? (
                <AdminDrawerProvider>
                  <AdminCheck>
                    <Component {...pageProps} />
                  </AdminCheck>
                </AdminDrawerProvider>
              ) : (
                <CustomerCheck>
                  <Component {...pageProps} />
                </CustomerCheck>
              )}
              </PriceClockProvider>
              <Toaster />
            </QueryClientProvider>
          </CustomizationOrderCountProvider>
        </CountProvider>
      </AuthProvider>
    </div>
  );
}
