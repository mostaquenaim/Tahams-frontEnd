import { createContext, useEffect, useState } from 'react';
import { apiGet, isBuildPhase } from '/utils/staticFetch';
import { SITE_URL, jsonLd, siteJsonLd } from '/utils/seo';

// What Google shows under the home page link: say what the shop sells.
const HOME_DESCRIPTION =
  'Tahams is a clothing brand from Bangladesh. Shop t-shirts, hoodies and more for men, women and kids online at tahamsbd.com.';
import ThemeProvider from '/Contexts/ThemeProvider';
import { scrollToSection } from '/utils/scrollToSection';
import ShopByCategory from '/components/ShopByCategory/ShopByCategory';
import WhyUs from '/components/WhyUs/WhyUs';
import Payment from '/components/Payment/Payment';
import StorePopUp from '/components/Home/StorePopUp';
import { initGtm } from '/utils/gtm';
import Head from 'next/head';
import NewArrival from '/components/Home/NewArrival/NewArrival';
import Popular from '/components/Home/Popular/Popular';
import HeroSlider from '/components/Home/HeroSlider';
import {
  FALLBACK_SLIDES,
  absoluteImageUrl,
  heroImageUrl,
} from '/utils/heroSlideRules';
import SectionShow from '/components/Home/SectionShow/SectionShow';
import PerfumeBox from '/components/Home/PerfumeBox';
import { getGuestCustomerInfo } from '/utils/guestCustomer';
import HomeSections from '/components/Home/HomeSections';
import PromoBannerCarousel from '/components/Swiper/PromotionalBanner';

export const CompanyContext = createContext(null);
{
  /* unused */
}

export default function Home({
  initialNewArrivals,
  initialPopularItems,
  initialHomeSections,
  heroSlides,
}) {
  const slides = heroSlides?.length ? heroSlides : FALLBACK_SLIDES;
  const firstSlide = slides[0];

  useEffect(() => {
    getGuestCustomerInfo();
  }, []);

  useEffect(() => {
    if (window.location.hash === '#about') {
      setTimeout(() => {
        scrollToSection('about');
      }, 300);
    }
  }, []);

  useEffect(() => {
    initGtm();
  }, []);

  const [photos, setPhotos] = useState([
    {
      link: '/products/details/bangladesh-map-customized-t-shirt-682',
      name: 'Signature Prints',
      item: '/customized/rivers-of-bd-og.jpg',
      onHover: '/customized/Animated_Water_Video_Generation.mp4',
    },
    {
      link: '/customize-tee',
      name: 'Customize Your Own Tee',
      item: '/customized/customization-cover.jpg',
    },
    {
      link: '/products/details/just-cant-customize-733',
      // name: 'Signature Prints',
      item: '/customized/just-cant.jpg',
    },
    {
      link: '/products/details/dragon-ball-z-customized-t-shirt--742',
      // name: 'Signature Prints',
      item: '/customized/dragon-ball-z.jpg',
    },
    {
      link: '/products/details/power-rangers-customize--741',
      // name: 'Signature Prints',
      item: '/customized/adventure.jpg',
    },
    {
      link: '/products/details/best-life-customize--740',
      // name: 'Signature Prints',
      item: '/customized/sky-high-vibe.jpg',
    },
  ]);

  const [bigbossProducts, srtBigbossProducts] = useState([
    {
      link: '/products/details/bangladesh-map-customized-t-shirt-682',
      item: '/bigboss/Black-Basic-Tee-BB.jpg',
    },
    {
      link: '/customize-tee',
      item: '/bigboss/thumbnail.jpg',
    },
    {
      link: '/products/details/just-cant-customize-733',
      item: '/bigboss/Maroon-Basic-Tee-BB.jpg',
    },
    {
      link: '/products/details/dragon-ball-z-customized-t-shirt--742',
      item: '/bigboss/Marshmallow-Basic-Tee-BB.jpg',
    },
    {
      link: '/products/details/power-rangers-customize--741',
      item: '/bigboss/Navy-Basic-Tee-BB.jpg',
    },
  ]);

  const [layout, setLayout] = useState('style1');
  const [treasureClicked, setTreasureClicked] = useState(false);
  const [isTreasureClicked, setIsTreasureClicked] = useState(false);

  useEffect(() => {
    const treasureClicked = localStorage.getItem('treasureClicked') === 'true';
    setIsTreasureClicked(treasureClicked);
  }, [treasureClicked]);

  const handleTreasureBox = () => {
    localStorage.setItem('treasureClicked', true);
    setTreasureClicked(!treasureClicked);
  };

  return (
    <div className="">
      <CompanyContext.Provider value="unused">
        <ThemeProvider>
          <Head>
            <title>Tahams - The Unique Way of Life</title>
            <meta name="description" content={HOME_DESCRIPTION} />
            <link rel="canonical" href={`${SITE_URL}/`} />
            <meta
              property="og:title"
              content="Tahams - The Unique Way of Life"
            />
            <meta property="og:description" content={HOME_DESCRIPTION} />
            <meta property="og:url" content={`${SITE_URL}/`} />
            <meta property="og:type" content="website" />
            <meta property="og:site_name" content="Tahams" />
            <script
              key="site-jsonld"
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: jsonLd(siteJsonLd()) }}
            />
            <meta
              property="og:image"
              content={absoluteImageUrl(firstSlide.desktopImage)}
            />

            {/* The first slide's photo is the biggest thing on the page:
                start loading it right away (the phone photo on phones). */}
            {firstSlide.mobileImage ? (
              <>
                <link
                  key="hero-preload-desktop"
                  rel="preload"
                  as="image"
                  href={heroImageUrl(firstSlide.desktopImage)}
                  media="(min-width: 641px)"
                  fetchpriority="high"
                />
                <link
                  key="hero-preload-mobile"
                  rel="preload"
                  as="image"
                  href={heroImageUrl(firstSlide.mobileImage)}
                  media="(max-width: 640px)"
                  fetchpriority="high"
                />
              </>
            ) : (
              <link
                key="hero-preload"
                rel="preload"
                as="image"
                href={heroImageUrl(firstSlide.desktopImage)}
                fetchpriority="high"
              />
            )}
          </Head>

          {/* Live promo pop-up (decided by the server's clock, see component) */}
          <StorePopUp />
          <HeroSlider slides={slides} />
          <div className="relative">
            <section id="new-arrival">
              <NewArrival initialProducts={initialNewArrivals} />
              {/* <NewArrivalDraft/> */}
            </section>
            <HomeSections sections={initialHomeSections} />
            <section id="new-section">
              <SectionShow
                layout={layout}
                photos={photos}
                isEditing={true}
                onLayoutChange={setLayout}
              />{' '}
            </section>
            <Popular initialItems={initialPopularItems} />
            <section id="about">
              <WhyUs></WhyUs>
            </section>
            {/* <section id="bigboss-section">
            <SectionShow
              layout={'style6'}
              photos={bigbossProducts}
              isEditing={true}
              onLayoutChange={setLayout}
            />{' '}
          </section> */}
            {/* <ShopByCategory></ShopByCategory> */}
            <PerfumeBox
              handleTreasureBox={handleTreasureBox}
              treasureClicked={treasureClicked}
              isTreasureClicked={isTreasureClicked}
            />
          </div>
          <Payment></Payment>
          {/* <Footer></Footer> */}
        </ThemeProvider>
      </CompanyContext.Provider>
    </div>
  );
}

// Same HTML for every visitor, so build it once and rebuild it in the
// background at most every 60s, instead of rendering on every request.
// Prices and products on the homepage can be up to ~60s old; cart/checkout
// always load live prices. The pop-up is NOT part of this cached page: it is
// fetched live in the browser so it starts and ends on time.
const HOME_REVALIDATE_SECONDS = 60;

function toHomeProps(newArrivals, popularItems, homeSections, heroSlides) {
  return {
    // [] = the built-in cover (see FALLBACK_SLIDES)
    heroSlides: heroSlides?.slides || [],
    initialNewArrivals: (newArrivals || [])
      .filter((arrival) => arrival.serial !== 'discontinued')
      .sort((a, b) => Number(a.serial) - Number(b.serial)),
    initialPopularItems: popularItems || [],
    initialHomeSections: homeSections || [],
    // the moment these prices were worked out (Contexts/PriceClock.js)
    pricedAt: Date.now(),
  };
}

export async function getStaticProps() {
  try {
    const [newArrivals, popularItems, homeSections, heroSlides] =
      await Promise.all([
        apiGet('/admin/view-new-arrivals'),
        apiGet('/admin/view-popular-items'),
        apiGet('/admin/view-home-sections'),
        apiGet('/admin/hero-slides/live'),
      ]);

    return {
      props: toHomeProps(newArrivals, popularItems, homeSections, heroSlides),
      revalidate: HOME_REVALIDATE_SECONDS,
    };
  } catch (error) {
    console.error('Homepage data fetch failed:', error.message);
    // Outside the build, throwing keeps the last good page online.
    if (!isBuildPhase()) throw error;
    // During the build there is no previous page: ship an empty one and
    // retry soon.
    return { props: toHomeProps(), revalidate: 10 };
  }
}
