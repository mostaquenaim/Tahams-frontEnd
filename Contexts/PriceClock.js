import { createContext, useContext, useEffect, useState } from 'react';
import useAxiosPublic from '../Hooks/useAxiosPublic';
import { clockOffsetFrom } from '../utils/bdTime';

// The moment prices are worked out for (docs/DISCOUNTS.md in the backend).
//
// Checkout charges by the SERVER's clock, so the shop does too: the offset
// between this browser and the server comes from GET /admin/server-time.
// Discounts start and end on whole minutes (the backend refuses seconds), so
// re-drawing prices at every whole server minute switches them exactly when
// checkout does.
//
// A pre-rendered page passes `pricedAt` (the moment its HTML was priced) in
// its props: the first render uses it so the page hydrates without a
// mismatch, then the live clock takes over.

let offsetMs = 0;
/** Now on the server's clock, in ms. */
export const serverNow = () => Date.now() + offsetMs;

const PriceClockContext = createContext(null);

export function PriceClockProvider({ pricedAt, children }) {
  const axiosPublic = useAxiosPublic();
  const [now, setNow] = useState(() => (Number.isFinite(pricedAt) ? pricedAt : null));

  useEffect(() => {
    let timer;
    let alive = true;
    const tick = () => {
      if (!alive) return;
      const t = serverNow();
      setNow(t);
      // just after the next whole minute of the server clock
      timer = setTimeout(tick, 60_000 - (t % 60_000) + 50);
    };
    const sentAt = Date.now();
    axiosPublic
      .get('/admin/server-time')
      .then(({ data }) => {
        offsetMs = clockOffsetFrom(data?.serverNow, Math.round((sentAt + Date.now()) / 2));
      })
      .catch(() => {}) // keep this computer's clock; checkout still checks the total
      .finally(tick);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [axiosPublic]);

  return <PriceClockContext.Provider value={now}>{children}</PriceClockContext.Provider>;
}

/**
 * The moment to price at (ms). Components that show prices call this so
 * they re-draw when a discount starts or ends.
 */
export function usePriceNow() {
  const now = useContext(PriceClockContext);
  return now ?? serverNow();
}
