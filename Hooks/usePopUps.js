import { useQuery } from '@tanstack/react-query';
import useAxiosPublic from './useAxiosPublic';
import useAxiosSecure from './useAxiosSecure';
import { clockOffsetFrom } from '../utils/bdTime';

// Storefront pop-ups (backend: src/Admin/pop-ups/). Every response carries
// `serverNow`, turned into `clockOffset` (server clock minus this browser's
// clock) so countdowns and statuses use the server's time, not a computer
// clock that may be wrong.

export const POP_UPS_KEY = ['admin', 'popUps'];
export const LIVE_POP_UP_KEY = ['popUps', 'live'];

const noRetryOnDenied = (count, error) => {
  const status = error?.response?.status;
  return status !== 401 && status !== 403 && status !== 404 && count < 2;
};

const withOffset = (data, sentAt) => ({
  ...data,
  // midpoint of the request: best estimate of when the server read its clock
  clockOffset: clockOffsetFrom(data?.serverNow, Math.round((sentAt + Date.now()) / 2)),
});

// GET /admin/pop-ups - every pop-up with its status. Needs content:manage.
export const usePopUpsAdmin = () => {
  const axiosSecure = useAxiosSecure();
  return useQuery({
    queryKey: POP_UPS_KEY,
    queryFn: async () => {
      const sentAt = Date.now();
      const { data } = await axiosSecure.get('/admin/pop-ups');
      return withOffset(data, sentAt);
    },
    retry: noRetryOnDenied,
    refetchInterval: 60 * 1000,
  });
};

// One pop-up for the edit page (from the same list, so it shares the cache).
export const usePopUpAdmin = (id) => {
  const query = usePopUpsAdmin();
  const popUp = query.data?.popUps?.find((p) => String(p.id) === String(id)) || null;
  return { ...query, popUp };
};

// GET /admin/pop-ups/live - what the storefront shows right now. Fetched in
// the browser (not baked into the cached homepage) so a pop-up appears and
// disappears on time.
export const useLivePopUp = () => {
  const axiosPublic = useAxiosPublic();
  return useQuery({
    queryKey: LIVE_POP_UP_KEY,
    queryFn: async () => {
      const sentAt = Date.now();
      const { data } = await axiosPublic.get('/admin/pop-ups/live');
      return withOffset(data, sentAt);
    },
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: 1,
  });
};
