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

// After any slide change: rebuild the cached home page now (see
// pages/api/revalidate-home.js). Resolves true when it worked; on failure
// the page still updates by itself within a few minutes.
export const refreshHomePage = async () => {
  try {
    const token = window.localStorage.getItem('access_token');
    const res = await fetch('/api/revalidate-home', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    return res.ok;
  } catch {
    return false;
  }
};

export const useHeroSlidesAdmin = () => {
  const axiosSecure = useAxiosSecure();
  return useQuery({
    queryKey: HERO_SLIDES_KEY,
    queryFn: async () => (await axiosSecure.get('/admin/hero-slides')).data,
    retry: noRetryOnDenied,
  });
};
