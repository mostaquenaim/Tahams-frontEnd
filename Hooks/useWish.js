import { useQuery } from "@tanstack/react-query";
import useAxiosPublic from "./useAxiosPublic";
import { useContext, useEffect, useState } from "react";
import { AuthContext } from "/Contexts/Auth/AuthProvider";
import { getGuestCustomerInfo } from "/utils/guestCustomer";

// The wishlist of whoever is shopping: the same identity the product page's
// heart saves under (Firebase user, else the backend login, else the guest).
// It used to skip the backend login, so someone signed in that way saw an
// empty wishlist.
const useWish = () => {
    const axiosPublic = useAxiosPublic();
    const { user, backendEmail, loading } = useContext(AuthContext);
    const [email, setEmail] = useState(null);

    useEffect(() => {
        if (!loading) {
            setEmail(user?.email || backendEmail || getGuestCustomerInfo()?.email || null);
        }
    }, [loading, user, backendEmail]);

    const fetchWishData = async () => {
        const res = await axiosPublic.get(`/admin/get-wish-by-user/${encodeURIComponent(email)}`);
        return res.data;
    };

    const { isPending, refetch, data: wish = [] } = useQuery({
        queryKey: ['wish', email],
        queryFn: fetchWishData,
        enabled: !loading && !!email,
    });

    return [isPending, wish, refetch];
};

export default useWish;
