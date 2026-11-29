import { useQuery } from "@tanstack/react-query";
import useAxiosPublic from "./useAxiosPublic";
import { useContext, useEffect, useState } from "react";
import { AuthContext } from "/Contexts/Auth/AuthProvider";
import { getGuestCustomerInfo } from "../utils/guestCustomer";
import { cartAuthHeaders } from "../utils/cartAuth";

const useCart = () => {
    const axiosPublic = useAxiosPublic();
    const { user, backendEmail, loading } = useContext(AuthContext);
    const [guestUser, setGuestUser] = useState(null);

    // Check localStorage only on the client side
    useEffect(() => {
        if (typeof window !== "undefined") {
            const guestCustomerInfo = getGuestCustomerInfo();
            setGuestUser(guestCustomerInfo); 
        }
    }, []);

    // Same order as add-to-cart, buy-now and confirm-order. If this differs,
    // the cart page and checkout read different carts and checkout bounces
    // back here with "nothing to buy".
    const cartEmail = user?.email || backendEmail || guestUser?.email;

    const fetchCartData = async () => {
        if (!cartEmail) {
            return [];
        }

        const res = await axiosPublic.get(
            `/admin/get-all-carts?email=${encodeURIComponent(cartEmail)}`,
            { headers: await cartAuthHeaders(user, cartEmail) },
        );
        // console.log(res.data);
        const result = res.data.filter((item) => !item.isBought);
        // console.log(result);
        return result;
    };

    const { isPending: isLoading ,refetch, data: cart = [] } = useQuery({
        queryKey: ['cart', cartEmail],
        queryFn: fetchCartData,
        enabled: !loading && !!cartEmail,
    });

    return [isLoading, cart, refetch];
};

export default useCart;
