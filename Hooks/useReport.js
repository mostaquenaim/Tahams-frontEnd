import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useContext } from 'react';
import { AuthContext } from '/Contexts/Auth/AuthProvider';
import useAxiosSecure from './useAxiosSecure';
import { isValidRange } from '../utils/reportRange';

// The admin reports (backend src/Admin/reports): sales, products, inventory,
// customers, operations. `params` always carries from/to (Bangladesh dates,
// both included) plus any report options; empty values are left out.
//
// While new dates load, the last numbers stay on screen (keepPreviousData)
// and `isFetching` is true. Nothing is fetched for an invalid range.

export const reportQueryString = (params = {}) =>
  Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
    .join('&');

export const fetchReport = async (axiosSecure, name, params) => {
  const res = await axiosSecure.get(`/admin/reports/${name}?${reportQueryString(params)}`);
  return res.data;
};

/** The backend's message for a failed request, in plain words. */
export const reportErrorMessage = (error) => {
  if (!error) return '';
  const status = error.response?.status;
  const message = error.response?.data?.message;
  if (status === 403) return "Your role can't open this report.";
  if (status === 400 && message) return Array.isArray(message) ? message.join(' ') : String(message);
  if (!error.response) return "Couldn't reach the server. Check the connection and try again.";
  return 'The report could not be loaded. Please try again.';
};

const useReport = (name, params, { enabled = true } = {}) => {
  const { user, loading, backendEmail } = useContext(AuthContext);
  const axiosSecure = useAxiosSecure();
  const qs = reportQueryString(params);
  const validRange = isValidRange(params?.from, params?.to);

  const query = useQuery({
    queryKey: ['report', name, user?.email || backendEmail, qs],
    queryFn: () => fetchReport(axiosSecure, name, params),
    enabled: enabled && validRange && !loading && !!(user || backendEmail),
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
    // 400/403 won't change by asking again
    retry: (count, error) => {
      const status = error?.response?.status;
      return (!status || status >= 500) && count < 2;
    },
  });

  return {
    data: query.data,
    error: query.error,
    errorMessage: reportErrorMessage(query.error),
    isPending: query.isPending,
    isFetching: query.isFetching,
    refetch: query.refetch,
  };
};

export default useReport;
