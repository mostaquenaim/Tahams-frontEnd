import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import useAxiosSecure from './useAxiosSecure';
import { AUDIT_LOGS_KEY } from './useStaffAdmin';

// Colours, sizes and fabrics (backend: src/Admin/attributes). kind:
// 'colors' | 'sizes' | 'fabrics'. The backend checks every rule; these only
// call it.

export const attributesKey = (kind) => ['admin', 'attributes', kind];

// GET /admin/attributes/:kind -> [{ id, name, colorCode?, productCount }]
export const useAttributeList = (kind) => {
  const axiosSecure = useAxiosSecure();
  return useQuery({
    queryKey: attributesKey(kind),
    queryFn: async () => (await axiosSecure.get(`/admin/attributes/${kind}`)).data,
    staleTime: 0, // product counts change as products are edited
  });
};

const useAttributeMutation = (kind, request) => {
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars) => request(axiosSecure, vars).then((r) => r.data),
    // also after a refusal: someone else may have changed the list
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: attributesKey(kind) }),
        queryClient.invalidateQueries({ queryKey: AUDIT_LOGS_KEY }),
      ]),
  });
};

// POST (no id) or PUT (id) { name, colorCode? }
export const useSaveAttribute = (kind) =>
  useAttributeMutation(kind, (axios, { id, ...body }) =>
    id == null
      ? axios.post(`/admin/attributes/${kind}`, body)
      : axios.put(`/admin/attributes/${kind}/${id}`, body),
  );

// DELETE; 409 while a product uses it
export const useDeleteAttribute = (kind) =>
  useAttributeMutation(kind, (axios, { id }) => axios.delete(`/admin/attributes/${kind}/${id}`));
