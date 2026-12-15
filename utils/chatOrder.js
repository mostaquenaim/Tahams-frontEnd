// "Order on WhatsApp / Messenger" on the product page: the chat opens with
// the order already written, so the customer only has to press send.
//
// The WhatsApp number and Messenger link are the ones on the admin
// "Site info" page (Hooks/useSiteSettings), the same as the header and
// footer use.
import { whatsappUrl } from './siteSettings';

const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

/**
 * The message the chat opens with. Only what the customer has picked is
 * listed; anything not picked yet the staff simply ask about.
 *
 * { name, category, colour, size, quantity, price, priceIsFrom, url, inStock }
 */
export const chatOrderMessage = ({
  name,
  category,
  colour,
  size,
  quantity,
  price,
  priceIsFrom,
  url,
  inStock = true,
} = {}) => {
  const lines = [inStock ? 'Hi Tahams! I want to order:' : 'Hi Tahams! Is this available?'];
  const productName = clean(name);
  if (productName) lines.push(productName);
  if (clean(category)) lines.push(`Category: ${clean(category)}`);
  if (clean(colour)) lines.push(`Colour: ${clean(colour)}`);
  if (clean(size)) lines.push(`Size: ${clean(size)}`);
  const qty = Number(quantity);
  if (Number.isInteger(qty) && qty > 0) lines.push(`Quantity: ${qty}`);
  const amount = Number(price);
  if (Number.isFinite(amount) && amount > 0) {
    lines.push(`Price: ${priceIsFrom ? 'from ' : ''}৳${amount.toLocaleString('en-US')}`);
  }
  if (clean(url)) lines.push(clean(url));
  return lines.join('\n');
};

/** WhatsApp chat with the message typed in, or null without a number. */
export const whatsappOrderUrl = (phone, message) => {
  const base = whatsappUrl(phone);
  if (!base || base === 'https://wa.me/') return null;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
};

/**
 * Messenger chat (an m.me link) with the message typed in where Messenger
 * supports it; any other link is used exactly as saved. Null without one.
 */
export const messengerOrderUrl = (link, message) => {
  const href = clean(link);
  if (!href) return null;
  try {
    const url = new URL(href);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!message || !/(^|\.)m\.me$/i.test(url.hostname)) return url.toString();
    // spaces as %20, not "+" (which some apps show as a plus)
    url.searchParams.delete('text');
    url.hash = '';
    const sep = url.search ? '&' : '?';
    return `${url.toString()}${sep}text=${encodeURIComponent(message)}`;
  } catch {
    return null;
  }
};
