import { useQuery, useQueryClient } from '@tanstack/react-query';
import useAxiosSecure from './useAxiosSecure';

// Admin view of the site menu (GET /admin/menu/manage, catalog:manage):
//   groups:     [{ id, name, slug, aliases, serial, hideInMenu, seriesCount }]
//   series:     [{ id, name, slug, aliases, serial, filename, navGroupId, hideInMenu }]
//   categories: [{ id, name, seriesId, isDisabled, typeCount,
//                  labels: [{ id, name, sortOrder, isDefault, typeCount }] }]
// `refresh()` reloads it and the storefront menu (['menu']) after a change.
const useMenuManage = () => {
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['menu-manage'],
    queryFn: async () => (await axiosSecure.get('/admin/menu/manage')).data,
  });
  const refresh = async () => {
    queryClient.invalidateQueries({ queryKey: ['menu'] });
    await refetch();
  };
  return {
    groups: data?.groups || [],
    series: data?.series || [],
    categories: data?.categories || [],
    isPending,
    isError,
    refresh,
  };
};

export default useMenuManage;
