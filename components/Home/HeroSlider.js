import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { FiChevronLeft, FiChevronRight, FiPause, FiPlay } from 'react-icons/fi';
import { classifyLink } from '../../utils/popUpRules';
import { FALLBACK_SLIDES, heroImageUrl } from '../../utils/heroSlideRules';
import { scrollToSection } from '../../utils/scrollToSection';

// The big photo slider at the top of the home page. Slides are managed in
// the admin panel (Settings > Home slider); the home page passes them in
// from getStaticProps, so the first photo is in the HTML and loads first.
//
// One slide: no autoplay, dots or arrows. Several: a slide every
// SLIDE_MS (the active dot fills up meanwhile), paused while the pointer or
// keyboard focus is on the slider, with a pause button, arrow keys, swipe,
// and no autoplay for people who ask their device for reduced motion.

const SLIDE_MS = 6000;

const ALIGN = {
  left: { box: 'justify-start', text: 'text-left items-start' },
  center: { box: 'justify-center', text: 'text-center items-center' },
  right: { box: 'justify-end', text: 'text-right items-end' },
};

// A soft shade only behind the text, so the photo stays clean elsewhere.
// Phones: text sits at the bottom, so the shade rises from the bottom.
// Wider screens: it comes from the side the text is on.
const SHADE_COLOUR = {
  light: 'from-black/75 via-black/35 to-transparent',
  dark: 'from-white/70 via-white/20 to-transparent',
};
const SHADE_SIDE = { left: 'sm:bg-gradient-to-r', center: 'sm:bg-gradient-to-t', right: 'sm:bg-gradient-to-l' };

// A link that works for site pages, "/#section" on the home page (smooth
// scroll) and other websites (new tab). `preview` draws it without linking.
function SlideLink({ url, className, children, tabIndex, preview, ariaLabel }) {
  const router = useRouter();
  const link = classifyLink(url);
  if (!link || preview) {
    return (
      <span className={className} aria-label={ariaLabel}>
        {children}
      </span>
    );
  }
  if (!link.internal) {
    return (
      <a href={link.href} target="_blank" rel="noopener noreferrer" className={className} tabIndex={tabIndex} aria-label={ariaLabel}>
        {children}
      </a>
    );
  }
  const hash = link.href.match(/^\/#([A-Za-z][\w-]*)$/);
  const onClick = hash
    ? (e) => {
        if (router?.pathname === '/' && document.getElementById(hash[1])) scrollToSection(hash[1], e);
      }
    : undefined;
  return (
    <Link href={link.href} onClick={onClick} className={className} tabIndex={tabIndex} aria-label={ariaLabel}>
      {children}
    </Link>
  );
}

// One slide (photo + text). Also the live preview in the admin form, so
// admins see exactly what customers see. `forceMobile` makes the preview use
// the phone photo whatever the window size.
export function HeroSlide({ slide, active = true, first = false, preview = false, forceMobile = false, onImageError }) {
  const dark = slide.textColour === 'dark';
  const align = ALIGN[slide.textPosition] || ALIGN.left;
  const shadeColour = SHADE_COLOUR[dark ? 'dark' : 'light'];
  const shadeSide = SHADE_SIDE[slide.textPosition] || SHADE_SIDE.left;
  const hasText = !!(slide.eyebrow || slide.heading || slide.subheading || slide.buttons?.length);
  const desktop = heroImageUrl(slide.desktopImage);
  const mobile = heroImageUrl(slide.mobileImage) || desktop;
  const tabIndex = active ? undefined : -1;
  const Heading = first ? 'h1' : 'h2';
  // Phone classes, plus the bigger-screen ones unless previewing a phone.
  const rc = (base, wider) => (forceMobile ? base : `${base} ${wider}`);

  const solid = dark
    ? 'bg-black text-white hover:bg-neutral-800'
    : 'bg-white text-black hover:bg-neutral-200';
  const outline = dark
    ? 'border border-black text-black hover:bg-black hover:text-white'
    : 'border border-white text-white hover:bg-white hover:text-black';

  return (
    <div className="absolute inset-0">
      {desktop ? (
        forceMobile ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mobile} alt={slide.alt} className="h-full w-full object-cover" draggable={false} />
        ) : (
          <picture>
            {slide.mobileImage && <source media="(max-width: 640px)" srcSet={mobile} />}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={desktop}
              alt={slide.alt}
              className="h-full w-full object-cover"
              draggable={false}
              data-hero-slide={slide.id}
              onError={onImageError}
              loading={first ? 'eager' : 'lazy'}
              decoding={first ? 'sync' : 'async'}
              fetchpriority={first ? 'high' : undefined}
            />
          </picture>
        )
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-neutral-200 text-4xl text-neutral-500">
          Choose a photo to see the preview
        </div>
      )}

      {hasText && (
        <div className={`pointer-events-none absolute inset-0 bg-gradient-to-t ${forceMobile ? '' : shadeSide} ${shadeColour}`} />
      )}

      {/* Whole-slide link (only when the slide has no buttons). Under the text. */}
      {slide.slideUrl && !slide.buttons?.length && (
        <SlideLink url={slide.slideUrl} preview={preview} tabIndex={tabIndex} ariaLabel={slide.heading || slide.alt} className="absolute inset-0 z-10" />
      )}

      {hasText && (
        <div
          className={`pointer-events-none absolute inset-0 z-20 flex ${rc('items-end px-6 pb-14', 'sm:items-center sm:px-12 sm:pb-0 lg:px-20')} ${align.box}`}
        >
          <div className={`flex max-w-xl flex-col ${align.text} ${dark ? 'text-black' : 'text-white'}`}>
            {slide.eyebrow && (
              <p className={`mb-3 font-medium uppercase tracking-[0.3em] ${rc('text-[11px]', 'sm:text-xs')}`}>{slide.eyebrow}</p>
            )}
            {slide.heading && (
              <Heading className={`font-semibold leading-tight tracking-tight ${rc('text-3xl', 'sm:text-4xl lg:text-6xl')}`}>
                {slide.heading}
              </Heading>
            )}
            {slide.subheading && (
              <p className={`mt-3 max-w-md leading-relaxed ${rc('text-sm', 'sm:mt-4 sm:text-base')} ${dark ? 'text-black/80' : 'text-white/90'}`}>
                {slide.subheading}
              </p>
            )}
            {slide.buttons?.length > 0 && (
              <div className={`pointer-events-auto mt-6 flex flex-wrap gap-3 ${align.box}`}>
                {slide.buttons.map((b, i) => (
                  <SlideLink
                    key={i}
                    url={b.url}
                    preview={preview}
                    tabIndex={tabIndex}
                    className={`inline-flex min-h-[44px] items-center justify-center px-6 text-xs font-semibold uppercase tracking-[0.2em] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${dark ? 'focus-visible:ring-black' : 'focus-visible:ring-white focus-visible:ring-offset-black'} ${rc('', 'sm:px-8')} ${i === 0 ? solid : outline}`}
                  >
                    {b.text}
                  </SlideLink>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// The frame every slide sits in. Phones: exactly 4:5, the shape of the phone
// photo, so it shows uncut. Wider screens: same heights as before.
export const HERO_FRAME =
  'relative aspect-[4/5] w-full overflow-hidden bg-neutral-900 sm:aspect-auto sm:h-[64vh] lg:h-[72vh] 2xl:h-[76vh]';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function HeroSlider({ slides: given = [] }) {
  // Slides whose photo failed to load are skipped (e.g. a slide deleted a
  // moment ago is still in an older copy of the page, but its photo is
  // gone). If every photo fails, the built-in cover shows instead.
  const [broken, setBroken] = useState(() => new Set());
  const markBroken = useCallback(
    (id) => setBroken((prev) => (prev.has(String(id)) ? prev : new Set(prev).add(String(id)))),
    [],
  );
  const working = given.filter((s) => !broken.has(String(s.id)));
  const slides = working.length ? working : given.length ? FALLBACK_SLIDES : [];
  const count = slides.length;
  const many = count > 1;
  const [active, setActive] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const touchX = useRef(null);
  const sectionRef = useRef(null);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setReduced(true);
      setUserPaused(true); // no autoplay unless they press play
    }
  }, []);
  useEffect(() => {
    if (active >= count) setActive(0);
  }, [active, count]);
  // A photo that failed before React started fired its error too early for
  // onError; find those once after mount.
  useEffect(() => {
    sectionRef.current?.querySelectorAll('img[data-hero-slide]').forEach((img) => {
      if (img.complete && img.naturalWidth === 0) markBroken(img.dataset.heroSlide);
    });
  }, [markBroken]);

  const go = useCallback((i) => setActive(((i % count) + count) % count), [count]);
  const next = useCallback(() => go(active + 1), [go, active]);
  const prev = useCallback(() => go(active - 1), [go, active]);

  if (!count) return null;
  const playing = many && !userPaused;
  const running = playing && !hovered && !focused;

  const onKeyDown = (e) => {
    if (!many) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      next();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prev();
    }
  };

  return (
    <div className="relative w-full pt-16 lg:pt-48">
      <section
        ref={sectionRef}
        aria-roledescription="carousel"
        aria-label="Featured"
        /* `isolate`: the slide layers' z-index stays inside the slider, so
           they can never paint over the site's fixed top bar. */
        className={`group isolate ${HERO_FRAME}`}
        onKeyDown={onKeyDown}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          if (!sectionRef.current?.contains(e.relatedTarget)) setFocused(false);
        }}
        onTouchStart={(e) => {
          touchX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (!many || touchX.current === null) return;
          const dx = (e.changedTouches[0]?.clientX ?? touchX.current) - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 50) (dx < 0 ? next : prev)();
        }}
      >
        <div aria-live={running ? 'off' : 'polite'} className="absolute inset-0">
          {slides.map((slide, i) => (
            <div
              key={slide.id ?? i}
              role={many ? 'group' : undefined}
              aria-roledescription={many ? 'slide' : undefined}
              aria-label={many ? `${i + 1} of ${count}` : undefined}
              aria-hidden={i !== active}
              className={`absolute inset-0 ${reduced ? '' : 'transition-opacity duration-700 ease-in-out'} ${
                i === active ? 'z-10 opacity-100' : 'pointer-events-none z-0 opacity-0'
              }`}
            >
              <HeroSlide
                slide={slide}
                active={i === active}
                first={i === 0}
                onImageError={slide.id === 'fallback' ? undefined : () => markBroken(slide.id)}
              />
            </div>
          ))}
        </div>

        {many && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label="Previous slide"
              className="absolute left-4 top-1/2 z-30 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white opacity-0 backdrop-blur-sm transition-opacity hover:bg-black/50 focus:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-white group-hover:opacity-100 md:flex"
            >
              <FiChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Next slide"
              className="absolute right-4 top-1/2 z-30 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white opacity-0 backdrop-blur-sm transition-opacity hover:bg-black/50 focus:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-white group-hover:opacity-100 md:flex"
            >
              <FiChevronRight className="h-5 w-5" />
            </button>

            <div className="absolute inset-x-0 bottom-4 z-30 flex items-center justify-center gap-3 px-16">
              <div className="flex items-center gap-1">
                {slides.map((slide, i) => (
                  <button
                    key={slide.id ?? i}
                    type="button"
                    onClick={() => go(i)}
                    aria-label={`Show slide ${i + 1} of ${count}`}
                    aria-current={i === active ? 'true' : undefined}
                    className="group/dot flex h-8 items-center px-1 focus:outline-none"
                  >
                    <span className="relative block h-[3px] w-6 overflow-hidden rounded-full bg-white/40 group-focus-visible/dot:ring-2 group-focus-visible/dot:ring-white sm:w-10">
                      {i === active && (
                        <span
                          key={`${active}-${playing}`}
                          className="absolute inset-y-0 left-0 bg-white"
                          style={
                            playing
                              ? {
                                  width: '100%',
                                  transformOrigin: 'left',
                                  animation: `hero-dot-fill ${SLIDE_MS}ms linear forwards`,
                                  animationPlayState: running ? 'running' : 'paused',
                                }
                              : { width: '100%' }
                          }
                          onAnimationEnd={playing ? next : undefined}
                        />
                      )}
                    </span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setUserPaused((p) => !p)}
                aria-label={userPaused ? 'Play slideshow' : 'Pause slideshow'}
                className="flex h-8 w-8 items-center justify-center rounded-full text-white/90 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {userPaused ? <FiPlay className="h-4 w-4" /> : <FiPause className="h-4 w-4" />}
              </button>
            </div>
          </>
        )}
      </section>
      <style jsx global>{`
        @keyframes hero-dot-fill {
          from {
            transform: scaleX(0);
          }
          to {
            transform: scaleX(1);
          }
        }
      `}</style>
    </div>
  );
}
