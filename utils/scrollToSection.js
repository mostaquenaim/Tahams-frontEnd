// Smooth-scrolls to a section, stopping just below the site's fixed top bar
// (components/Header/NavBarCompRe.js, data-site-header). That bar only shows
// once the page is scrolled, so the position is checked again when the
// scroll ends and corrected if the bar now covers the section's start.
const GAP = 16;

const headerBottom = () => {
  const bar = document.querySelector('[data-site-header]');
  if (!bar) return 0;
  const r = bar.getBoundingClientRect();
  return r.height > 0 && r.top <= 1 ? r.bottom : 0;
};

export const scrollToSection = (id, e) => {
  e?.preventDefault();
  const el = document.getElementById(id);
  if (!el) return;
  const go = () =>
    window.scrollTo({
      top: el.getBoundingClientRect().top + window.scrollY - headerBottom() - GAP,
      behavior: 'smooth',
    });
  go();
  const fix = () => {
    if (el.getBoundingClientRect().top < headerBottom()) go();
  };
  if ('onscrollend' in window) window.addEventListener('scrollend', fix, { once: true });
  else setTimeout(fix, 900);
};
