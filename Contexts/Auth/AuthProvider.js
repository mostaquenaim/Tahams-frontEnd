import { createContext, useEffect, useState } from "react";
import { GoogleAuthProvider, createUserWithEmailAndPassword, getAuth, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut } from "firebase/auth";
import PropTypes from "prop-types"; // Import PropTypes
import axios from "axios";
import { auth } from '/firebase'

export const AuthContext = createContext(null);

// Fired by useAxiosSecure when the backend answers 401 (expired, revoked,
// suspended account): the backend session is gone, so backendEmail must go too.
export const SESSION_ENDED_EVENT = 'tahams:session-ended';

// localStorage.email only means something while its access_token is still
// there. A forced sign-out used to leave the email behind on its own, which
// made a logged-out visitor shop under the old account's email.
const readBackendEmail = () => {
    if (typeof window === 'undefined') return null;
    const email = localStorage.getItem('email');
    if (email && !localStorage.getItem('access_token')) {
        localStorage.removeItem('email');
        return null;
    }
    return email || null;
};
const provider = new GoogleAuthProvider();

const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [showGotoCart, setShowGotoCart] = useState(false)
    // Admins created via scripts/seed-admin.ts sign in through this
    // backend's own password check (/admin/signin) and never touch
    // Firebase, so `user` above stays null for them forever. This tracks
    // that there's still a valid backend session, mirroring localStorage.email
    // which login.js's storeSession() writes on every login.
    const [backendEmail, setBackendEmail] = useState(readBackendEmail);

    useEffect(() => {
        const onSessionEnded = () => setBackendEmail(null);
        window.addEventListener(SESSION_ENDED_EVENT, onSessionEnded);
        return () => window.removeEventListener(SESSION_ENDED_EVENT, onSessionEnded);
    }, []);

    // A token being present doesn't mean it still works: suspension, a
    // password reset or expiry revoke it on the server while it sits in
    // localStorage. Ask once per page load. Without this, a visitor whose
    // session died keeps shopping in the old account's cart. A plain axios
    // call, not useAxiosSecure, so a storefront visitor isn't sent to /login.
    useEffect(() => {
        const token = typeof window !== 'undefined' && localStorage.getItem('access_token');
        if (!token || !localStorage.getItem('email')) return;
        let cancelled = false;
        axios
            .get(`${process.env.NEXT_PUBLIC_API}/admin/me`, {
                headers: { Authorization: `Bearer ${token}` },
            })
            .catch((error) => {
                // Only a definite "this session is dead" clears it; a network
                // hiccup leaves the session alone.
                if (cancelled || error?.response?.status !== 401) return;
                localStorage.removeItem('access_token');
                localStorage.removeItem('email');
                setBackendEmail(null);
            });
        return () => {
            cancelled = true;
        };
    }, []);


    // onAuthStateChanged below is what normally flips loading back to
    // false, but it only fires on an actual auth state change - a rejected
    // sign-in/sign-up (wrong password, email already in use, etc.) never
    // triggers it, so without the explicit reset here `loading` gets stuck
    // true forever after any failed attempt, and every page that gates on
    // it (e.g. /dashboard, /my-orders) shows a permanent spinner.
    const createUser = (email, password) => {
        setLoading(true);
        return createUserWithEmailAndPassword(auth, email, password).catch((error) => {
            setLoading(false);
            throw error;
        });
    }

    const signIn = (email, password) => {
        setLoading(true);
        return signInWithEmailAndPassword(auth, email, password).catch((error) => {
            setLoading(false);
            throw error;
        });
    }

    const logOut = () => {
        setLoading(true);
        setBackendEmail(null);
        if (typeof window !== 'undefined') {
            localStorage.removeItem('email');
        }
        return signOut(auth);
    }

    const handleGoogleSignIn = () => {
        signInWithPopup(auth, provider)
            .then((result) => {
                setUser(result.user);
            }).catch(() => {});
    }

    useEffect(() => {
        const unSubscribe = onAuthStateChanged(auth, currentUser => {
            setUser(currentUser);
            setLoading(false);
        });
        return () => {
            unSubscribe();
        }
    }, [])

    const authInfo = {
        user,
        setUser,
        loading,
        setLoading,
        createUser,
        signIn,
        logOut,
        handleGoogleSignIn,
        setShowGotoCart,
        showGotoCart,
        backendEmail,
        setBackendEmail,
    }

    return (
        <AuthContext.Provider value={authInfo}>
            {children}
        </AuthContext.Provider>
    );
};

AuthProvider.propTypes = {
    children: PropTypes.node.isRequired,
};

export default AuthProvider;