const randomId = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    // randomUUID needs a secure context; getRandomValues doesn't.
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

export const getGuestCustomerInfo = (user) => {
    // console.log(user,'usersss');
     // Check for guest customer info in localStorage
     let guestCustomerInfo = JSON.parse(localStorage.getItem('guestCustomerInfo'));

    if (!guestCustomerInfo) {
        // The guest email is the only thing that unlocks a guest's cart (see
        // the backend's CartOwnerGuard), so it must be unguessable. The old
        // guest<timestamp><0-999> format still works for existing guests.
        const id = randomId();

        guestCustomerInfo = {
            username: `guest-${id}`,
            email: `guest-${id}@tahamsbd.com`,
        };

        localStorage.setItem('guestCustomerInfo', JSON.stringify(guestCustomerInfo));
    }
    
    localStorage.setItem('userInfo', JSON.stringify(guestCustomerInfo));

    return guestCustomerInfo;
}

// Remembers a tracking token this guest's browser has earned by placing an
// order, so /my-orders can list them later without a login. This is the
// same proof-of-ownership the per-order lookup already relies on (token +
// matching email) - it never introduces a plain email-only lookup, which
// would be an IDOR (see admin.service.ts's getAllBuyingHistories comments).
export const addGuestOrderToken = (token) => {
    if (!token) return;

    const tokens = JSON.parse(localStorage.getItem('guestOrderTokens')) || [];
    if (!tokens.includes(token)) {
        tokens.push(token);
        localStorage.setItem('guestOrderTokens', JSON.stringify(tokens));
    }
};

export const getGuestOrderTokens = () => {
    return JSON.parse(localStorage.getItem('guestOrderTokens')) || [];
};

// Reassigns whatever cart items/orders this browser's guest identity had
// (still just this synthetic localStorage email, never anything the
// account actually owns) over to the real account that just logged in or
// registered - otherwise items added before signing in silently disappear
// from the account's cart, since they stayed tied to the guest email.
// Clears guestCustomerInfo afterward so a later logged-out guest session on
// this browser starts a fresh identity instead of reusing an already-merged
// one.
export const mergeGuestCartIntoAccount = async (axiosClient, realEmail) => {
    if (typeof window === 'undefined' || !realEmail) return;

    const guestInfo = JSON.parse(localStorage.getItem('guestCustomerInfo') || 'null');
    const guestEmail = guestInfo?.email;

    if (!guestEmail || guestEmail === realEmail) return;

    // The backend only merges into the account the token proves. The
    // caller has just stored this session's access_token.
    const token = localStorage.getItem('access_token');
    if (!token) return;

    try {
        await axiosClient.post(
            '/admin/merge-guest-cart',
            { guestEmail, realEmail },
            { headers: { Authorization: `Bearer ${token}` } },
        );
        localStorage.removeItem('guestCustomerInfo');
    } catch (error) {
        console.error('Failed to merge guest cart:', error.message);
    }
};
