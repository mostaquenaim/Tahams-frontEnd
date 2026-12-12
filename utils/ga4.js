import { cartSubtotal, discountOf, unitPrice } from './pricing';

export const pushToDataLayer = (eventName, ecommerceData, user_email) => {
  window.dataLayer = window.dataLayer || [];

  const ecommercePayload = {
    ...ecommerceData,
  };

  if (user_email) {
    // Append `user_email` to each item (if items exist)
    if (Array.isArray(ecommercePayload.items)) {
      ecommercePayload.items = ecommercePayload.items.map((item) => ({
        ...item,
        user_email,
      }));
    } else {
      // Or add it at the root if no items array
      ecommercePayload.user_email = user_email;
    }
  }

  window.dataLayer.push({
    event: eventName,
    ecommerce: ecommercePayload,
  });
};

// push items into an array
export const generateTempItems = (selectedItems) =>
  selectedItems.map((item) => ({
    item_id: item.product.id,
    item_name: item.product.name,
    // the colour saved on the line ("Royal Blue"); older lines: the first
    // word of the name, as before
    item_color: item.colorName || item.ProductName?.split(' ')[0] || 'Unknown',
    item_series: item.category?.category?.category?.name || 'N/A',
    main_category: item.category?.category?.name || 'N/A',
    sub_category: item.category?.name || 'N/A',
    // the size's own price when it has one (same as the cart charges)
    item_price: Number(
      unitPrice(item.product, item.variant?.priceOverride).toFixed(0),
    ),
    quantity: Number(item.Quantity) || 1,
    total_views: item.product.totalViews || 0,
    selected_size: item.size || null,
    selected_maleSize: item.maleSize || null,
    selected_femaleSize: item.femaleSize || null,
    // the discount the line is priced with (own or product type's)
    discount_percent: discountOf(item.product),
  }));

// discounted vat price (same rounding the backend charges)
export const discountedPrice = (items) => cartSubtotal(items);
