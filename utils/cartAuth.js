// Cart routes only serve a real account's cart to someone who proves they
// own that email (see the backend's CartOwnerGuard). Guest carts need no
// token: their random guest email is the secret.
//
// Proof is the Firebase ID token when a Firebase user is signed in, else
// this backend's own JWT (staff and admins who log in without Firebase).

// Same pattern as the backend's src/Global/guest-email.ts: the old
// guest<ms><0-999>@tahamsbd.com and the new guest-<uuid>@tahamsbd.com.
export const GUEST_EMAIL_RE =
  /^guest(\d+|-[0-9a-f]{8}(-?[0-9a-f]{4}){3}-?[0-9a-f]{12})@tahamsbd\.com$/i;

export const isGuestEmail = (email) => GUEST_EMAIL_RE.test((email || '').trim());

export const cartAuthHeaders = async (user, email) => {
  // A token on a guest request could only hurt: a stale one is refused
  // with 401 and the guest would lose their cart.
  if (!email || isGuestEmail(email)) return {};

  if (user?.getIdToken) {
    try {
      return { Authorization: `Bearer ${await user.getIdToken()}` };
    } catch (error) {
      console.error('Could not get a Firebase ID token:', error.message);
    }
  }

  const token =
    typeof window !== 'undefined' && localStorage.getItem('access_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};
