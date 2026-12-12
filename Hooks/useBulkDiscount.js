import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import useAxiosSecure from './useAxiosSecure';
import { AUDIT_LOGS_KEY } from './useStaffAdmin';

// Product type discounts (backend: src/Admin/Controllers/
// discount.controller.ts, permission pricing:discount; docs/DISCOUNTS.md).
// A type's discount lives on the type; every product in it gets the higher
// of that and its own discount. The backend checks everything; these hooks
// only call it.

export const DISCOUNT_PREVIEW_KEY = ['admin', 'discountPreview'];
export const DISCOUNT_TYPES_KEY = ['admin', 'discountTypes'];
export const OWN_DISCOUNTS_KEY = ['admin', 'ownDiscounts'];

// Cached reads that carry product prices/discounts and so go stale after a
// discount change (useProduct, useLoadProducts, useLoadProductsByCat,
// useSearch, useCart). Prefix match: ['products'] covers ['products', email].
export const PRODUCT_PRICE_KEYS = [
  ['products'],
  ['unpublishedProducts'],
  ['productsByCat'],
  ['searchedItems'],
  ['cart'],
];

const sortedIds = (ids) => [...ids].sort((a, b) => a - b);

const useInvalidateDiscounts = () => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      ...PRODUCT_PRICE_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      queryClient.invalidateQueries({ queryKey: DISCOUNT_PREVIEW_KEY }),
      queryClient.invalidateQueries({ queryKey: DISCOUNT_TYPES_KEY }),
      queryClient.invalidateQueries({ queryKey: OWN_DISCOUNTS_KEY }),
      queryClient.invalidateQueries({ queryKey: AUDIT_LOGS_KEY }),
    ]);
};

// GET /admin/discounts/product-types -> [{ id, name, categoryName,
// seriesName, isDisabled, discountPercentage, discountStartsAt,
// discountEndsAt, productCount, status }]
export const useDiscountTypes = () => {
  const axiosSecure = useAxiosSecure();
  return useQuery({
    queryKey: DISCOUNT_TYPES_KEY,
    queryFn: async () => (await axiosSecure.get('/admin/discounts/product-types')).data,
    staleTime: 0,
  });
};

// GET /admin/update-discount/preview -> { productTypeCount, productCount,
// productsWithOwnDiscount }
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

// PUT /admin/update-discount { categoryIds, discountPercentage, startsAt,
// endsAt } -> { message, updatedCount, productCount }
export const useBulkDiscount = () => {
  const axiosSecure = useAxiosSecure();
  const invalidate = useInvalidateDiscounts();
  return useMutation({
    mutationFn: async ({ categoryIds, discountPercentage, startsAt = null, endsAt = null }) =>
      (
        await axiosSecure.put('/admin/update-discount', {
          categoryIds,
          discountPercentage,
          startsAt,
          endsAt,
        })
      ).data,
    onSuccess: invalidate,
  });
};

// GET /admin/discounts/own?categoryIds= -> products in these types with a
// discount of their own [{ id, name, slug, discountPercentage,
// discountStartsAt, discountEndsAt, status }]
export const useOwnDiscounts = (categoryIds, { enabled = true } = {}) => {
  const axiosSecure = useAxiosSecure();
  const ids = sortedIds(categoryIds);
  return useQuery({
    queryKey: [...OWN_DISCOUNTS_KEY, ids],
    queryFn: async () =>
      (
        await axiosSecure.get('/admin/discounts/own', {
          params: { categoryIds: ids.join(',') },
        })
      ).data,
    enabled: enabled && ids.length > 0,
    staleTime: 0,
    retry: false,
  });
};

// POST /admin/discounts/own/clear { categoryIds, productIds } ->
// { message, clearedIds, clearedCount }
export const useClearOwnDiscounts = () => {
  const axiosSecure = useAxiosSecure();
  const invalidate = useInvalidateDiscounts();
  return useMutation({
    mutationFn: async ({ categoryIds, productIds }) =>
      (await axiosSecure.post('/admin/discounts/own/clear', { categoryIds, productIds })).data,
    onSettled: invalidate,
  });
};
