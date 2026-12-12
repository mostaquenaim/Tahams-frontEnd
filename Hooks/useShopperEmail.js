import { useCallback, useContext, useEffect, useRef } from 'react';
import { AuthContext } from '/Contexts/Auth/AuthProvider';
import { getGuestCustomerInfo } from '../utils/guestCustomer';

// Longest a click waits for sign-in to finish loading before it goes on with
// what is known (the backend login, else the guest identity).
const AUTH_WAIT_MS = 8000;

// The email a cart / wishlist action is saved under, worked out at the
// moment of the click: the same order as useCart and checkout (signed-in
// email, backend login, guest), so the item lands in the cart they read.
//
// A click while sign-in is still loading waits for it. Before, such a click
// sent an empty email: the backend saved a cart line with no owner, and Buy
// now bounced the shopper to an empty cart. Falling back to the guest email
// at once would be wrong too: a signed-in shopper's item would land in the
// guest cart.
//
//   const shopperEmail = useShopperEmail();
//   const email = await shopperEmail(); // '' only if even a guest id fails
export default function useShopperEmail() {
  const { user, backendEmail, loading } = useContext(AuthContext);

  // Read by the click's callback after awaiting, so it sees the state of
  // the render in which loading finished, not the one it was clicked in.
  const latest = useRef({ user, backendEmail, loading });
  latest.current = { user, backendEmail, loading };

  const waiting = useRef([]);
  useEffect(() => {
    if (loading) return;
    waiting.current.splice(0).forEach((resolve) => resolve());
  }, [loading]);
  // Nothing left hanging if the page closes while waiting.
  useEffect(() => () => waiting.current.splice(0).forEach((resolve) => resolve()), []);

  return useCallback(async () => {
    if (latest.current.loading) {
      await new Promise((resolve) => {
        waiting.current.push(resolve);
        setTimeout(resolve, AUTH_WAIT_MS);
      });
    }
    const { user: u, backendEmail: b } = latest.current;
    if (u?.email) return u.email;
    if (b) return b;
    try {
      return getGuestCustomerInfo()?.email || '';
    } catch {
      return ''; // storage blocked (private mode etc.)
    }
  }, []);
}

// Shown when no email could be worked out at all.
export const NO_SHOPPER_MESSAGE =
  'Sorry, we could not start your cart. Please refresh the page and try again.';
