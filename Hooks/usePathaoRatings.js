import { useQuery } from '@tanstack/react-query';
import useAxiosSecure from './useAxiosSecure';

export const PATHAO_RATINGS_KEY = 'pathaoRatings';

// Saved Pathao delivery histories by order id. Only reads what staff already
// looked up; it never makes the backend call Pathao.
const usePathaoRatings = (orderIds, isEnabled = true) => {
  const axiosSecure = useAxiosSecure();
  const ids = [...orderIds].sort((a, b) => a - b).join(',');

  const { data, isSuccess } = useQuery({
    queryKey: [PATHAO_RATINGS_KEY, ids],
    queryFn: async () =>
      (
        await axiosSecure.get('/admin/customer-delivery-history/saved', {
          params: { orders: ids },
        })
      ).data,
    enabled: isEnabled && ids.length > 0,
  });

  return { ratings: data || {}, isLoaded: isSuccess };
};

export default usePathaoRatings;
