import { useQuery } from '@tanstack/react-query';
import useAxiosSecure from './useAxiosSecure';

// Home-page photo slider (backend: src/Admin/hero-slides/). The storefront
// reads GET /admin/hero-slides/live in the home page's getStaticProps; this
// hook is for the admin page. Needs content:manage.

export const HERO_SLIDES_KEY = ['admin', 'heroSlides'];

const noRetryOnDenied = (count, error) => {
  const status = error?.response?.status;
  return status !== 401 && status !== 403 && status !== 404 && count < 2;
};

export const useHeroSlidesAdmin = () => {
  const axiosSecure = useAxiosSecure();
  return useQuery({
    queryKey: HERO_SLIDES_KEY,
    queryFn: async () => (await axiosSecure.get('/admin/hero-slides')).data,
    retry: noRetryOnDenied,
  });
};
