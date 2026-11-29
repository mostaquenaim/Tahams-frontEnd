import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import useAxiosSecure from './useAxiosSecure';
import { AUDIT_LOGS_KEY } from './useStaffAdmin';

// Bulk discount by product type (backend: src/Admin/Controllers/
// discount.controller.ts, permission pricing:discount). The backend validates
// and applies the change in one statement; these hooks only call it.

export const DISCOUNT_PREVIEW_KEY = ['admin', 'discountPreview'];

// Cached reads that carry product prices/discounts and so go stale after a
// bulk discount (useProduct, useLoadProducts, useLoadProductsByCat,
// useSearch, useCart). Prefix match: ['products'] covers ['products', email].
export const PRODUCT_PRICE_KEYS = [
  ['products'],
  ['unpublishedProducts'],
  ['productsByCat'],
  ['searchedItems'],
  ['cart'],
];

const sortedIds = (ids) => [...ids].sort((a, b) => a - b);

// GET /admin/update-discount/preview -> { productTypeCount, productCount }
export const useDiscountPreview = (categoryIds, { enabled = true } = {}) => {
  const axiosSecure = useAxiosSecure();
  const ids = sortedIds(categoryIds);
  return useQuery({
    queryKey: [...DISCOUNT_PREVIEW_KEY, ids],
    queryFn: async () =>
      (
        await axiosSecure.get('/admin/update-discount/preview', {
          params: { categoryIds: ids.join(',') },
        })
      ).data,
    enabled: enabled && ids.length > 0,
    staleTime: 0, // counts change as products are added; ask every time
    retry: false,
  });
};

// PUT /admin/update-discount -> { message, updatedCount }
export const useBulkDiscount = () => {
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ categoryIds, discountPercentage }) =>
      (
        await axiosSecure.put('/admin/update-discount', {
          categoryIds,
          discountPercentage,
        })
      ).data,
    onSuccess: () =>
      Promise.all([
        ...PRODUCT_PRICE_KEYS.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
        queryClient.invalidateQueries({ queryKey: DISCOUNT_PREVIEW_KEY }),
        queryClient.invalidateQueries({ queryKey: AUDIT_LOGS_KEY }),
      ]),
  });
};
