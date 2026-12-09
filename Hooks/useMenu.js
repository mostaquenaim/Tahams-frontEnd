import { useQuery } from '@tanstack/react-query';
import useAxiosPublic from './useAxiosPublic';

// The whole site menu in one call (GET /admin/menu, built from data the admin
// panel manages: menu groups, series, categories, labels; backend
// docs/MENU.md):
//   entries: [
//     { kind: 'group', id, name, slug, series: [Series] },
//     { kind: 'series', ...Series },
//   ]
//   Series   = { id, name, slug, filename, categories: [Category] }
//   Category = { id, name, sections: [{ label: string|null, types: [{ id, name }] }] }
// A category without labels has one section with label null.
const useMenu = () => {
  const axiosPublic = useAxiosPublic();
  const { data, isPending, isError } = useQuery({
    queryKey: ['menu'],
    queryFn: async () => {
      const res = await axiosPublic.get('/admin/menu');
      return Array.isArray(res.data?.entries) ? res.data.entries : [];
    },
    staleTime: 5 * 60 * 1000,
  });
  return { entries: data || [], isPending, isError };
};

export default useMenu;
