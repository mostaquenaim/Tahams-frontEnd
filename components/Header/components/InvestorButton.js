import Link from 'next/link';
import { ArrowUpRight, TrendingUp } from 'lucide-react';

<<<<<<< HEAD
// Sourced from frontend/.env (`NEXT_PUBLIC_INVESTOR_URL` is exposed to
// browser-rendered navigation components by Next.js).
export const INVESTOR_URL = process.env.NEXT_PUBLIC_INVESTOR_URL;
=======
// Sourced from frontend/.env. The Next config makes this public URL available
// to browser-rendered navigation components.
export const INVESTOR_URL = process.env.INVESTOR_URL;
>>>>>>> 69bae2315845f1aab2ba2a101f11fadf5a685d24

// The arrow badge and the label share one hover state: hovering any part of
// the pill (not just the text) moves the arrow out of the corner.
const ARROW_CLASS =
  'transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transform-none';

// Desktop navbar CTA. A white pill on the black header is the same look the
// old outlined button used on hover, so it stays part of the nav while being
// the most noticeable thing in it. Lifts, glows and catches a sheen on hover;
// presses down on click.
export const InvestorNavButton = () => (
  <Link
    href={INVESTOR_URL}
    target="_blank"
    rel="noopener noreferrer"
    className="group relative inline-flex h-10 items-center gap-2 overflow-hidden whitespace-nowrap rounded-full bg-white pl-4 pr-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-black ring-1 ring-black/5 transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-0.5 hover:shadow-[0_10px_28px_-8px_rgba(255,255,255,0.55)] focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black active:translate-y-0 active:scale-[0.97] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100 xl:pl-5 xl:text-xs"
  >
    <span className="relative z-10">Join as an Investor</span>
    <span className="relative z-10 flex h-7 w-7 flex-none items-center justify-center rounded-full bg-black text-white transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transform-none">
      <ArrowUpRight size={14} strokeWidth={2.5} className={ARROW_CLASS} />
    </span>
    {/* One-off light sweep across the pill on hover. */}
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-black/10 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full motion-reduce:hidden"
    />
    <span className="sr-only"> (opens in a new tab)</span>
  </Link>
);

// Mobile drawer version: a full-width card row, matching the drawer's
// rounded-2xl surfaces and black accents.
export const InvestorDrawerButton = ({ onClick }) => (
  <Link
    href={INVESTOR_URL}
    target="_blank"
    rel="noopener noreferrer"
    onClick={onClick}
    className="group mx-5 mt-4 flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-3 transition-[border-color,box-shadow,transform] duration-300 ease-out hover:border-black hover:shadow-[0_10px_24px_-14px_rgba(0,0,0,0.55)] focus:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 active:scale-[0.99] motion-reduce:transition-none"
  >
    <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-black text-white transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transform-none">
      <TrendingUp size={18} strokeWidth={2} />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-[15px] font-semibold text-gray-900">
        Join as an Investor
      </span>
      <span className="mt-0.5 block text-xs text-gray-500">
        Invest in Tahams&apos; growth
      </span>
    </span>
    <ArrowUpRight
      size={18}
      className={`flex-none text-gray-400 group-hover:text-black ${ARROW_CLASS}`}
    />
    <span className="sr-only"> (opens in a new tab)</span>
  </Link>
);
