import { Fragment, useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import {
  FaEye,
  FaSearchPlus,
  FaShoppingCart,
} from 'react-icons/fa';
import { FaHeart, FaRegHeart } from 'react-icons/fa6';
import toast from 'react-hot-toast';
import useAxiosPublic from '../../../Hooks/useAxiosPublic';
import useShopperEmail, { NO_SHOPPER_MESSAGE } from '../../../Hooks/useShopperEmail';
import { AuthContext } from '../../../Contexts/Auth/AuthProvider';
import 'react-inner-image-zoom/lib/InnerImageZoom/styles.css';
import ImageZoom from '../../draft/image-zoom-inner';
import { getGuestCustomerInfo } from '../../../utils/guestCustomer';
import Head from 'next/head';
import Loading from '/components/Loading';
import { productItem, trackShopEvent } from '../../../utils/ga4';
import { AddToWish } from '/utils/WishFunctions';
import { DeleteFromWish } from '/utils/WishFunctions';
import PeopleAlsoLike from '/components/Product/PeopleAlsoLike';
import ProductSize from '/components/Product/ProductSize';
import { FiChevronDown, FiChevronLeft, FiChevronRight, FiMinus, FiPlus } from 'react-icons/fi';
import { formatBDT, shownPrice } from '../../../utils/pricing';
import { usePriceNow } from '../../../Contexts/PriceClock';
import {
  colourStock,
  galleryPhotos,
  firstPhotoOf,
  keepOrNone,
  listedTypes,
  onlyOption,
  productColours,
  sellableTypes,
  sizeOptions,
  typeLabel,
  typeWithMostInStock,
} from '../../../utils/variants';
import { MAX_LINE_QUANTITY } from '../../../utils/cartLimits';
import { apiGet } from '../../../utils/staticFetch';
import {
  jsonLd,
  metaDescription,
  productJsonLd,
  productUrl,
  uploadedImageUrl,
} from '../../../utils/seo';
import AddedToCartBar from '/components/Cart/AddedToCartBar';
import ChatToOrder from '/components/Product/ChatToOrder';
import {
  Breadcrumbs,
  buttonPrimary,
  buttonSecondary,
} from '/components/Storefront/StorefrontUI';

import { Swiper, SwiperSlide } from 'swiper/react';
import { Zoom, Thumbs, Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/zoom';
import 'swiper/css/thumbs';
import 'swiper/css/navigation';

const Product = ({ product }) => {
  // console.log('product-test', product.productPictures);
  const [isAddedToWishlist, setAddedToWishlist] = useState(false);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedMaleSize, setSelectedMaleSize] = useState('');
  const [selectedFemaleSize, setSelectedFemaleSize] = useState('');
  const [selectedCategory, setSelectedCategory] = useState();
  // product_color id of the colour picked (see utils/variants.js)
  const [selectedColourId, setSelectedColourId] = useState(null);
  const [mainSwiper, setMainSwiper] = useState(null);
  const [selectedImage, setSelectedImage] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [isAddedToCart, setIsAddedToCart] = useState(false);
  const { user, backendEmail, loading, setShowGotoCart } =
    useContext(AuthContext);
  const [userInfo, setUserInfo] = useState(null);
  const [pending, setPending] = useState(false);
  const [wishId, setWishId] = useState(-1);
  const [customEmail, setCustomEmail] = useState('');
  // Ref on the size picker: "Add to cart" without a size scrolls to it.
  const sizeRef = useRef(null);

  const router = useRouter();
  const axiosPublic = useAxiosPublic();
  // Cart, Buy now and wishlist work out the email when clicked (waiting for
  // sign-in to finish loading): customEmail is '' until then.
  const shopperEmail = useShopperEmail();

  const viewCount = async () => {
    // console.log('line 32');
    const customerEmail = user?.email || backendEmail || getGuestCustomerInfo()?.email;

    try {
      await axiosPublic.post(
        `/admin/increase-product-view/${product.id}?email=${customerEmail}`,
      );
    } catch (error) {
      console.error('Error updating view count:', error);
    }
  };

  // set selected image
  const [thumbsSwiper, setThumbsSwiper] = useState(null);

  // view count
  useEffect(() => {
    viewCount();
  }, []);

  // Room under the footer for the sticky phone buy bar (see globals.css).
  useEffect(() => {
    document.body.classList.add('has-mobile-buy-bar');
    return () => document.body.classList.remove('has-mobile-buy-bar');
  }, []);

  // store user data from local storage
  useEffect(() => {
    const storedUserInfo = JSON.parse(localStorage.getItem('userInfo'));
    setUserInfo(storedUserInfo);
  }, []);

  // check if wished
  useEffect(() => {
    // Scroll to top of the page
    window.scrollTo(0, 100);

    checkIfWished(product.id, customEmail);
  }, [product, userInfo, customEmail]);

  // Default choice, once per product: first type, first colour with stock.
  // No size unless there is only one: the shopper must pick it (a
  // preselected S got added on phones before the sizes were even seen).
  // (Not on login changes: that would undo the shopper's choice.)
  useEffect(() => {
    const types = sellableTypes(product);
    if (types.length === 0) return;
    const colours = productColours(product);
    const colour =
      colours.find((c) => colourStock(c) > 0) || colours[0] || null;
    const type = typeWithMostInStock(product, colour, types);
    setSelectedCategory(type.id);
    setSelectedColourId(colour?.id ?? null);
    setSelectedSize(onlyOption(sizeOptions(product, colour, type.id))?.name ?? '');
    setQuantity(1);
  }, [product]);

  // default category id
  useEffect(() => {
    const defaultCategoryId = parseInt(
      localStorage.getItem('defaultCategoryId'),
    );
    // only a type this product is listed in
    if (
      defaultCategoryId &&
      sellableTypes(product).some((t) => t.id === defaultCategoryId)
    ) {
      handleCategoryChange(defaultCategoryId);
    }
  }, [loading]);

  // set custom email
  useEffect(() => {
    // Same order as useCart and buy-now, so the item lands in the cart that
    // checkout reads.
    if (!loading) {
      setCustomEmail(user?.email || backendEmail || getGuestCustomerInfo().email);
    }
  }, [loading, user, backendEmail]);

  const checkIfWished = async (productId, customerEmail) => {
    setPending(true);
    try {
      const result = await axiosPublic.get(
        `admin/check-wish-by-user-and-product`,
        {
          params: {
            productId: productId,
            customerEmail: customerEmail,
          },
        },
      );

      // console.log(result.data);

      setWishId(result.data?.wished?.id);
      setAddedToWishlist(result.data.isWished);
    } catch (error) {
      console.error('Error checking wish:', error);
      // Handle the error accordingly
    } finally {
      setPending(false);
    }
  };

  // console.log(product, 'product');
  const {
    sellingPrice,
    filename,
    description,
    longDescription,
    ifStock,
    name,
    vatPercentage,
    totalViews,
    color,
  } = product;

  // Colour, size and price picked (utils/variants.js).
  const colours = productColours(product);
  const selectedColour =
    colours.find((c) => c.id === selectedColourId) || colours[0] || null;
  const options = selectedCategory
    ? sizeOptions(product, selectedColour, selectedCategory)
    : [];
  const selectedOption = selectedSize
    ? options.find((o) => o.name === selectedSize) || null
    : // a size-less product's one option has no name
      options.length === 1 && options[0].name == null
      ? options[0]
      : null;
  // What one piece costs, exactly as cart and checkout charge it
  // (utils/pricing.js): the size's own price if it has one, else the
  // product's. Before a size is picked, the lowest size price.
  // A picked size without its own price costs the product's selling price,
  // never the "from" price (that is another, cheaper size's).
  const pricedBySize =
    product.priceFrom != null && product.priceFrom !== product.priceTo;
  const priceOverride = selectedOption
    ? (selectedOption.price ?? null)
    : pricedBySize
      ? product.priceFrom
      : null;
  // Highest live discount (the product's own or its type's) at the
  // server's now; re-drawn when one starts or ends.
  const priceNow = usePriceNow();
  const price = shownPrice(product, priceOverride, priceNow);

  // GA4 "view_item": once per product opened (also when moving from one
  // product page to another without a reload), at the price shown first.
  useEffect(() => {
    trackShopEvent('view_item', () => {
      const shop = productItem({ product, priceOverride, now: priceNow });
      return { value: shop.price, items: [shop] };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id]);

  // Every photo: featured, each colour's, then the product's others
  // (utils/variants.js galleryPhotos). Picking a colour jumps to its photos;
  // moving to a colour's photo picks that colour.
  const photos = galleryPhotos(product);
  const displayImages = photos.map(
    (p) => `${process.env.NEXT_PUBLIC_API}/admin/getimage/${p.filename}`,
  );

  const uniqueCategories = sellableTypes(product);

  // add to wish
  const addToWishlist = async () => {
    const email = await shopperEmail();
    if (!email) {
      toast.error(NO_SHOPPER_MESSAGE);
      return;
    }
    if (isAddedToWishlist) {
      DeleteFromWish(product, email, wishId, checkIfWished);
    } else {
      AddToWish(product, email, checkIfWished);
    }
  };

  const handleSizeChange = (size) => {
    setSelectedSize(size);
    setQuantity(1);
    if (product.pscs[0].category.category.category.name == 'Couples') {
      setSelectedMaleSize(size);
    }
  };

  const handleFemaleSizeChange = (size) => {
    setSelectedFemaleSize(size);
    setQuantity(1);
  };

  const handleCategoryChange = (categoryId) => {
    setSelectedCategory(categoryId);
    // keep the size if this type sells it in this colour
    const opts = sizeOptions(product, selectedColour, categoryId);
    setSelectedSize(keepOrNone(opts, selectedSize)?.name ?? '');
    setQuantity(1);
  };

  const handleColourChange = (colourId, { fromPhoto = false } = {}) => {
    if (colourId === selectedColour?.id) return;
    const colour = colours.find((c) => c.id === colourId) || null;
    setSelectedColourId(colourId);
    const opts = sizeOptions(product, colour, selectedCategory);
    setSelectedSize(keepOrNone(opts, selectedSize)?.name ?? '');
    setQuantity(1);
    if (!fromPhoto) {
      // to this colour's photos; a colour without its own stays put
      const at = firstPhotoOf(photos, colourId);
      if (at >= 0) mainSwiper?.slideTo?.(at);
    }
  };

  // Swiped or clicked to a colour's own photo: pick that colour.
  const handlePhotoChange = (swiper) => {
    const colourId = photos[swiper?.activeIndex]?.colourId;
    if (colourId != null && colours.length > 1) {
      handleColourChange(colourId, { fromPhoto: true });
    }
  };
  // Swiper may keep the first handler it got; always call the latest.
  const photoChangeRef = useRef(handlePhotoChange);
  photoChangeRef.current = handlePhotoChange;

  // Nothing to add: no size picked, or it is sold out. Tells the shopper.
  const cannotAdd = () => {
    if (!selectedOption) {
      toast.error('Please choose a size.', { id: 'choose-size' });
      // on phones the sizes may be off screen (sticky buttons)
      sizeRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      return true;
    }
    if (!(selectedOption.stock > 0)) {
      toast.error('Sorry, this size is sold out in this colour.', {
        id: 'choose-size',
      });
      return true;
    }
    return false;
  };

  const handleQuantityDecrease = () => {
    if (quantity > 1) {
      setQuantity(quantity - 1);
    }
  };

  const handleQuantityIncrease = () => {
    if (!selectedOption) {
      toast.error('Please choose a size.', { id: 'stock-limit' });
      return;
    }
    const left = selectedOption.stock;
    if (quantity >= left) {
      // Fixed id: tapping + repeatedly replaces the toast instead of
      // stacking copies of it.
      toast.error(
        `No more stock available. Only ${left} left${
          selectedOption.name ? ` in size ${selectedOption.name}` : ''
        }.`,
        { id: 'stock-limit' },
      );
    } else if (quantity >= MAX_LINE_QUANTITY) {
      toast.error(`You can order up to ${MAX_LINE_QUANTITY} of this item at a time.`, {
        id: 'stock-limit',
      });
    } else {
      setQuantity(quantity + 1);
    }
  };

  // cart add handling
  const handleAddToCart = async () => {
    if (!ifStock) {
      return;
    }

    if (
      product.pscs[0].category.category.category.name == 'Couples' &&
      (!selectedFemaleSize || !selectedSize)
    ) {
      toast.error('You have to select a size for each');
    } else if (cannotAdd()) {
      return;
    } else {
      setIsAddedToCart(true);

      // Use guest customer info for cart addition
      try {
        const email = await shopperEmail();
        if (!email) {
          toast.error(NO_SHOPPER_MESSAGE);
          return; // finally resets the button
        }
        // Make a POST request to the backend endpoint for adding to the cart
        const response = await axiosPublic.post('/admin/add-to-cart', {
          productId: product?.productId,
          // the colour + size picked; category/size/colorId too, for an
          // older backend
          variantId: selectedOption.variantId,
          category: selectedCategory,
          size: selectedSize,
          maleSize: selectedMaleSize,
          femaleSize: selectedFemaleSize,
          Quantity: quantity,
          colorId: selectedColour?.colorId ?? color?.id,
          customerEmail: email,
        });

        // console.log(response.data, 'rspdar');

        // console.log(response.data,'cart data');
        localStorage.setItem('defaultCartItem', response.data.id);

        if (response.status >= 200 && response.status <= 205) {
          // Cart item added successfully
          toast.success('Item added to the cart', {
            duration: 3000,
          });
          // Only after a successful add; a new value restarts the bar's timer.
          setShowGotoCart(Date.now());
          trackAddToCart();
        } else {
          // Handle error
          toast.error('Failed to add item to the cart');
        }
      } catch (error) {
        console.error('Error:', error);
        toast.error(
          error?.response?.data?.message ||
            'An error occurred while adding to the cart',
        );
      } finally {
        // Set a timer to reset the state after 700 milliseconds
        setTimeout(() => {
          setIsAddedToCart(false);
        }, 700);
      }
    }
  };

  // GA4 "add_to_cart" for the colour, size and quantity just added, at the
  // price the cart charges for it.
  const trackAddToCart = () =>
    trackShopEvent('add_to_cart', () => {
      const shop = productItem({
        product,
        priceOverride,
        quantity,
        type: listedTypes(product).find((t) => String(t.id) === String(selectedCategory)),
        colour: selectedColour?.name,
        size: [selectedSize, selectedFemaleSize].filter(Boolean).join(' + '),
        now: priceNow,
      });
      return { value: shop.price * shop.quantity, items: [shop] };
    });

  // buy now handling
  const handleBuyNow = async () => {
    if (!ifStock) {
      return;
    }

    if (
      product.pscs[0].category.category.category.name === 'Couples' &&
      (!selectedFemaleSize || !selectedSize)
    ) {
      // Ensure sizes are selected for couples' products
      toast.error('You have to select a size for each');
    } else if (cannotAdd()) {
      return;
    } else {
      try {
        const email = await shopperEmail();
        if (!email) {
          toast.error(NO_SHOPPER_MESSAGE);
          return;
        }
        // Add product to the cart for the logged-in user
        const response = await axiosPublic.post('/admin/add-to-cart', {
          productId: product?.productId,
          variantId: selectedOption.variantId,
          category: selectedCategory,
          size: selectedSize,
          maleSize: selectedMaleSize,
          femaleSize: selectedFemaleSize,
          Quantity: quantity,
          colorId: selectedColour?.colorId ?? color?.id,
          customerEmail: email,
          // only this line is checked out: the cart's other lines of the
          // same size don't count against the stock
          buyNow: true,
        });

        if (response.status >= 200 && response.status <= 205) {
          trackAddToCart();
          localStorage.setItem(
            'selectedItems',
            JSON.stringify([response.data]),
          );

          // Redirect to the buy-now page
          router.push({
            pathname: '/buy-now',
          });
        } else {
          toast.error('Failed to buy item');
        }
      } catch (error) {
        console.error('Error:', error);
        toast.error(
          error?.response?.data?.message || 'An error occurred while buying',
        );
      }
    }
  };

  const isCouples =
    product.pscs[0].category.category.category.name == 'Couples';
  const isAdmin = userInfo && userInfo.role == 'admin';
  const hasDiscount = price.percent > 0 && price.before > price.now;
  const seriesName = product.pscs[0].category.category.category.name;
  const canBuy = ifStock && !isAdmin;

  // "Order on WhatsApp / Messenger" (components/Product/ChatToOrder.js):
  // what the shopper has picked so far, at the price shown on this page.
  const chosenType = uniqueCategories.find(
    (t) => String(t.id) === String(selectedCategory),
  );
  const chatSize = isCouples
    ? [
        selectedSize && `Him ${selectedSize}`,
        selectedFemaleSize && `Her ${selectedFemaleSize}`,
      ]
        .filter(Boolean)
        .join(', ')
    : selectedSize;
  const chatOrder = {
    name: product.name,
    category:
      uniqueCategories.length > 1 && chosenType
        ? typeLabel(chosenType, uniqueCategories)
        : '',
    colour: selectedColour?.name,
    size: chatSize,
    quantity,
    price: price.now,
    priceIsFrom: pricedBySize && !selectedOption,
    url: productUrl(product),
    inStock: ifStock,
  };
  // GA4 "generate_lead": a chat opened to order this product.
  const trackChatOrder = (method) =>
    trackShopEvent('generate_lead', () => {
      const shop = productItem({
        product,
        priceOverride,
        quantity,
        type: listedTypes(product).find(
          (t) => String(t.id) === String(selectedCategory),
        ),
        colour: selectedColour?.name,
        size: [selectedSize, selectedFemaleSize].filter(Boolean).join(' + '),
        now: priceNow,
      });
      return {
        value: shop.price * shop.quantity,
        lead_source: method,
        items: [shop],
      };
    });

  // Search and share-preview data (utils/seo.js). Products without a
  // description of their own still get one, so Google doesn't pick a
  // random piece of the page.
  const pageTitle = `${product.name} - Tahams`;
  const canonicalUrl = productUrl(product);
  const metaText = metaDescription(
    description,
    longDescription,
    `${product.name} by Tahams${seriesName ? `, from the ${seriesName} collection` : ''}. Order online at tahamsbd.com.`,
  );
  const shareImage = uploadedImageUrl(photos[0]?.filename || filename);
  const productLd = productJsonLd(product, {
    now: priceNow,
    description: metaText,
    url: canonicalUrl,
  });

  return (
    <div className="bg-white">
      <Head>
        <title>{pageTitle}</title>
        <meta name="description" content={metaText} />
        {canonicalUrl && <link rel="canonical" href={canonicalUrl} />}
        <meta property="og:type" content="product" />
        <meta property="og:site_name" content="Tahams" />
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={metaText} />
        {canonicalUrl && <meta property="og:url" content={canonicalUrl} />}
        {shareImage && <meta property="og:image" content={shareImage} />}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={pageTitle} />
        <meta name="twitter:description" content={metaText} />
        {shareImage && <meta name="twitter:image" content={shareImage} />}
        {productLd && (
          <script
            key="product-jsonld"
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: jsonLd(productLd) }}
          />
        )}
      </Head>
      <div className="max-w-7xl mx-auto px-4 min-h-screen pt-40 lg:pt-56 pb-16">
        <Breadcrumbs
          items={[
            { label: 'Home', href: '/' },
            { label: seriesName },
            { label: name },
          ]}
        />

        <div className="grid gap-8 lg:grid-cols-2 lg:gap-14">
          {/* Product Image */}
          <div className="min-w-0">
            {/* `isolate`: badges stay under the fixed navbar when scrolling. */}
            <div className="relative isolate overflow-hidden rounded-2xl border border-gray-100 bg-gray-50">
              {hasDiscount && (
                <span className="absolute left-3 top-3 z-10 rounded-full bg-black px-3 py-1 text-xs font-semibold text-white">
                  {price.percent}% OFF
                </span>
              )}
              {!ifStock && (
                <span className="absolute right-3 top-3 z-10 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold text-white">
                  Out of stock
                </span>
              )}
              <Swiper
                onSwiper={setMainSwiper}
                onSlideChange={(s) => photoChangeRef.current(s)}
                modules={[Zoom, Thumbs]}
                zoom={{ maxRatio: 8 }}
                thumbs={{
                  swiper:
                    thumbsSwiper && !thumbsSwiper.destroyed
                      ? thumbsSwiper
                      : null,
                }}
                className="aspect-[3/4] w-full cursor-zoom-in"
              >
                {displayImages.map((img, idx) => (
                  <SwiperSlide key={idx}>
                    <div className="swiper-zoom-container">
                      <img
                        src={img}
                        alt={`${name} - photo ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </SwiperSlide>
                ))}
              </Swiper>
            </div>

            <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-gray-400">
              <FaSearchPlus className="h-3 w-3" />
              <span className="md:hidden">Double tap to zoom</span>
              <span className="hidden md:inline">Click to zoom</span>
            </p>

            {displayImages.length > 1 && (
              <div className="relative mt-3">
                <Swiper
                  onSwiper={setThumbsSwiper}
                  modules={[Thumbs, Navigation]}
                  navigation={{ nextEl: '.thumb-next', prevEl: '.thumb-prev' }}
                  spaceBetween={8}
                  slidesPerView="auto"
                  watchSlidesProgress={true}
                  className="px-8"
                >
                  {displayImages.map((img, idx) => (
                    <SwiperSlide
                      key={idx}
                      className="group !w-16 cursor-pointer lg:!w-20"
                    >
                      <img
                        src={img}
                        alt=""
                        loading="lazy"
                        className="h-20 w-16 rounded-lg border-2 border-transparent object-cover opacity-60 transition group-[.swiper-slide-thumb-active]:border-black group-[.swiper-slide-thumb-active]:opacity-100 lg:h-24 lg:w-20"
                      />
                    </SwiperSlide>
                  ))}
                </Swiper>

                <button
                  type="button"
                  aria-label="Previous photos"
                  className="thumb-prev absolute left-0 top-1/2 z-10 -translate-y-1/2 rounded-full border border-gray-100 bg-white p-1.5 shadow-sm transition-opacity hover:bg-gray-50 [&.swiper-button-disabled]:pointer-events-none [&.swiper-button-disabled]:opacity-0"
                >
                  <FiChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next photos"
                  className="thumb-next absolute right-0 top-1/2 z-10 -translate-y-1/2 rounded-full border border-gray-100 bg-white p-1.5 shadow-sm transition-opacity hover:bg-gray-50 [&.swiper-button-disabled]:pointer-events-none [&.swiper-button-disabled]:opacity-0"
                >
                  <FiChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Product Details */}
          <div className="min-w-0">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-gray-400">
                  {seriesName}
                </p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-gray-900 sm:text-3xl">
                  {name}
                </h1>
              </div>

              {/* Wishlist Icon */}
              {!loading ? (
                <button
                  type="button"
                  className={`shrink-0 rounded-full border p-3 text-lg transition ${
                    isAddedToWishlist
                      ? 'border-red-200 bg-red-50 text-red-500'
                      : 'border-gray-200 text-gray-500 hover:border-gray-400'
                  }`}
                  onClick={addToWishlist}
                  aria-pressed={isAddedToWishlist}
                  aria-label={
                    isAddedToWishlist
                      ? 'Remove from wishlist'
                      : 'Add to wishlist'
                  }
                >
                  {isAddedToWishlist ? <FaHeart /> : <FaRegHeart />}
                </button>
              ) : (
                <span className="loading loading-spinner loading-md"></span>
              )}
            </div>

            {/* price  */}
            <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-3xl font-bold text-gray-900">
                {pricedBySize && !selectedOption && (
                  <span className="mr-1 text-base font-normal text-gray-500">
                    from
                  </span>
                )}
                {formatBDT(price.now)}
              </span>
              {hasDiscount && (
                <>
                  <span className="text-base text-gray-400 line-through">
                    {formatBDT(price.before)}
                  </span>
                  <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600">
                    Save {formatBDT(price.before - price.now)}
                  </span>
                </>
              )}
            </div>
            {pricedBySize && (
              <p className="mt-1 text-xs text-gray-500">
                Price depends on the size.
              </p>
            )}
            {price.vat > 0 && (
              // The price above is what is charged; VAT is part of it.
              <p className="mt-1 text-xs text-gray-500">
                Includes {formatBDT(price.vat)} VAT ({vatPercentage}%)
              </p>
            )}

            {/* Stock Status */}
            <p
              className={`mt-3 inline-flex items-center gap-1.5 text-sm font-medium ${
                ifStock ? 'text-green-600' : 'text-red-600'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  ifStock ? 'bg-green-500' : 'bg-red-500'
                }`}
              />
              {ifStock ? 'In stock' : 'Out of stock'}
            </p>

            {/* views */}
            {userInfo?.role == 'admin' && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
                <FaEye /> {totalViews} views
              </p>
            )}

            {/* description  */}
            {description && (
              <p
                className="mt-4 text-sm leading-relaxed text-gray-600"
                style={{ whiteSpace: 'pre-line' }}
              >
                {description}
              </p>
            )}

            <div className="mt-6 space-y-5 border-t border-gray-100 pt-6">
              {/* Colour: swatches when it comes in several */}
              {colours.length > 1 ? (
                <div>
                  <p className="mb-2 text-sm font-medium text-gray-700">
                    Colour:{' '}
                    <span className="font-normal text-gray-900">
                      {selectedColour?.name}
                    </span>
                  </p>
                  <div
                    className="flex flex-wrap gap-2.5"
                    role="radiogroup"
                    aria-label="Colour"
                  >
                    {colours.map((c) => {
                      const active = c.id === selectedColour?.id;
                      const soldOut = colourStock(c) <= 0;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          title={`${c.name || 'Colour'}${soldOut ? ' (sold out)' : ''}`}
                          onClick={() => handleColourChange(c.id)}
                          className={`relative h-9 w-9 rounded-full border-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 ${
                            active
                              ? 'border-white ring-2 ring-black ring-offset-1'
                              : 'border-gray-200 hover:border-gray-500'
                          } ${soldOut ? 'opacity-40' : ''}`}
                          style={{ backgroundColor: c.colorCode || '#fff' }}
                        >
                          <span className="sr-only">{c.name}</span>
                          {soldOut && (
                            <span
                              aria-hidden="true"
                              className="absolute left-1/2 top-1/2 h-px w-9 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-gray-700"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : color && (
                <div className="flex items-center gap-3">
                  <p className="text-sm font-medium text-gray-700">Color</p>
                  <span className="inline-flex items-center gap-2 rounded-full border border-gray-200 py-1 pl-1 pr-3 text-sm text-gray-700">
                    <span
                      className="h-5 w-5 rounded-full border border-gray-200"
                      style={{ backgroundColor: color.colorCode }}
                    />
                    {color?.name}
                  </span>
                </div>
              )}

              {/* Category Dropdown */}
              {uniqueCategories.length > 1 && (
                <div>
                  <label
                    htmlFor="category"
                    className="mb-1.5 block text-sm font-medium text-gray-700"
                  >
                    Category
                  </label>
                  <select
                    id="category"
                    className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-black focus:ring-1 focus:ring-black"
                    value={selectedCategory || ''}
                    onChange={(e) =>
                      handleCategoryChange(parseInt(e.target.value))
                    }
                  >
                    {uniqueCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {typeLabel(category, uniqueCategories)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Size Selection */}
              <div ref={sizeRef} className="scroll-mt-48" />
              <ProductSize
                options={options}
                isCouples={isCouples}
                selectedSize={selectedSize}
                handleSizeChange={handleSizeChange}
                selectedFemaleSize={selectedFemaleSize}
                handleFemaleSizeChange={handleFemaleSizeChange}
              />

              {/* Quantity Selector */}
              {!isCouples && (
                <div className="flex items-center gap-4">
                  <label
                    htmlFor="quantity"
                    className="text-sm font-medium text-gray-700"
                  >
                    Quantity
                  </label>
                  <div className="inline-flex items-center overflow-hidden rounded-xl border border-gray-200">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      className="px-3 py-2.5 text-gray-600 transition hover:bg-gray-50 disabled:opacity-40"
                      onClick={handleQuantityDecrease}
                      disabled={quantity <= 1}
                    >
                      <FiMinus className="h-4 w-4" />
                    </button>
                    <input
                      id="quantity"
                      type="text"
                      className="w-12 border-x border-gray-200 py-2 text-center text-sm font-medium outline-none"
                      value={quantity}
                      readOnly
                    />
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      className="px-3 py-2.5 text-gray-600 transition hover:bg-gray-50"
                      onClick={handleQuantityIncrease}
                    >
                      <FiPlus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Add to Cart and Buy Now Buttons */}
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                className={buttonSecondary}
                disabled={!canBuy || isAddedToCart}
                onClick={handleAddToCart}
              >
                <FaShoppingCart />
                {!ifStock
                  ? 'Out of stock'
                  : isAddedToCart
                  ? 'Adding...'
                  : 'Add to cart'}
              </button>
              <button
                type="button"
                className={buttonPrimary}
                disabled={!canBuy}
                onClick={handleBuyNow}
              >
                {ifStock ? 'Buy now' : 'Out of stock'}
              </button>
            </div>
            {isAdmin && (
              <p className="mt-2 text-xs text-gray-500">
                Admin accounts can&apos;t place orders.
              </p>
            )}

            {/* Order by chat: WhatsApp / Messenger with the order typed in */}
            <ChatToOrder order={chatOrder} onChat={trackChatOrder} />

            {/* size chart  */}
            {product.pscs[0].category.filename && (
              <details className="group mt-6 rounded-2xl border border-gray-100 p-4">
                <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-gray-800">
                  Size chart
                  <FiChevronDown className="h-4 w-4 transition group-open:rotate-180" />
                </summary>
                <img
                  className="mt-3 w-full rounded-lg"
                  loading="lazy"
                  src={`${process.env.NEXT_PUBLIC_API}/admin/getimage/${product.pscs[0].category.filename}`}
                  alt="Size chart"
                />
              </details>
            )}
          </div>
        </div>

        {/* Long Description */}
        {longDescription && (
          <section className="mt-12 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <h2 className="mb-3 text-lg font-semibold text-gray-900">
              More about this product
            </h2>
            <div
              className="text-sm leading-relaxed text-gray-600"
              style={{ whiteSpace: 'pre-line' }}
            >
              {longDescription}
            </div>
          </section>
        )}

        {/* people also like  */}
        <PeopleAlsoLike
          category={product.pscs[0].category.id}
          currentProductId={product.id}
        />
      </div>
      {/* Phones/tablets: Add to cart + Buy now always within thumb reach.
          Desktop keeps only the buttons next to the product details. */}
      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-gray-200 bg-white/95 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-2">
          <div className="mr-1 shrink-0">
            <p className="text-base font-bold leading-tight text-gray-900">
              {pricedBySize && !selectedOption && (
                <span className="mr-0.5 text-xs font-normal text-gray-500">
                  from
                </span>
              )}
              {formatBDT(price.now)}
            </p>
            {hasDiscount && (
              <p className="text-xs text-gray-400 line-through">
                {formatBDT(price.before)}
              </p>
            )}
          </div>
          <button
            type="button"
            className={`${buttonSecondary} min-w-0 flex-1 !px-2`}
            disabled={!canBuy || isAddedToCart}
            onClick={handleAddToCart}
          >
            {!ifStock
              ? 'Out of stock'
              : isAddedToCart
              ? 'Adding...'
              : 'Add to cart'}
          </button>
          <button
            type="button"
            className={`${buttonPrimary} min-w-0 flex-1 !px-2`}
            disabled={!canBuy}
            onClick={handleBuyNow}
          >
            {ifStock ? 'Buy now' : 'Out of stock'}
          </button>
        </div>
      </div>

      {/* Shown after a successful add (here or a quick add below) */}
      <AddedToCartBar raised />

    </div>
  );
};

// Product pages are the same for every visitor: cache each one and rebuild
// it in the background at most every 60s. Price and per-size stock shown
// here can be up to ~60s old; the cart and checkout load live data.
const PRODUCT_REVALIDATE_SECONDS = 60;

// Don't prebuild products at build time: each page is generated on its
// first visit, then served from cache.
export async function getStaticPaths() {
  return { paths: [], fallback: 'blocking' };
}

export async function getStaticProps({ params }) {
  const { id } = params;

  let product;
  try {
    product = await apiGet(
      `/admin/get-product-by-id/${encodeURIComponent(id)}`,
    );
  } catch (error) {
    // API down or slow. Throwing (rather than returning notFound) keeps the
    // last good copy of this page online instead of replacing it with a 404.
    console.error('Error fetching product:', error.message);
    throw error;
  }

  // Combined into another product (admin "Combine products"): its old link,
  // Google results and shared posts open that product. Permanent: combining
  // has no undo.
  if (product && typeof product === 'object' && product.mergedInto?.slug) {
    return {
      redirect: {
        destination: `/products/details/${encodeURIComponent(product.mergedInto.slug)}`,
        permanent: true,
      },
      revalidate: PRODUCT_REVALIDATE_SECONDS,
    };
  }

  // The backend answers an unknown product with an empty body.
  // A product listed nowhere (no product type) has no page.
  if (
    !product ||
    typeof product !== 'object' ||
    !Array.isArray(product.pscs) ||
    product.pscs.length === 0
  ) {
    return { notFound: true, revalidate: PRODUCT_REVALIDATE_SECONDS };
  }

  return {
    // pricedAt: the moment this page was priced (Contexts/PriceClock.js)
    props: { product, pricedAt: Date.now() },
    revalidate: PRODUCT_REVALIDATE_SECONDS,
  };
}

export default Product;
