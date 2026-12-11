import { classifyLink } from './popUpRules';

// Mirror of the backend's home-slider rules (Tahams-backend
// src/Admin/hero-slides/hero-slide-rules.ts), for instant feedback in the
// admin form. The backend checks everything again and is the authority.

export const MAX_LIVE_SLIDES = 8;
export const MAX_BUTTONS = 2;
export const ALT_MAX = 160;
export const EYEBROW_MAX = 40;
export const HEADING_MAX = 80;
export const SUBHEADING_MAX = 180;
export const BUTTON_TEXT_MAX = 24;
export const URL_MAX = 500;
export const IMAGE_MAX_BYTES = 8 * 1024 * 1024;

// Recommended photo sizes. The slider is about 2.4 : 1 on computers and
// about 4 : 5 on phones; photos are cropped to fill it (centre kept).
export const DESKTOP_SIZE = { width: 2400, height: 1000, minWidth: 1200, ratio: 2.4 };
export const MOBILE_SIZE = { width: 1080, height: 1350, minWidth: 600, ratio: 0.8 };

// When the backend has no slides (or can't be reached during the build), the
// home page shows this: the cover it showed before slides were managed in
// the admin panel.
export const FALLBACK_SLIDES = [
  {
    id: 'fallback',
    desktopImage: '/cover-photos/Tahams-Winter-Cover.jpg',
    mobileImage: null,
    alt: 'Tahams winter collection',
    eyebrow: 'Premium Collection',
    heading: 'Design Your Thought',
    subheading:
      'Customize premium tees with your unique style — bold, distinctive, and crafted exclusively for you.',
    buttons: [
      { text: 'Customize Now', url: '/customize-tee' },
      { text: 'View Collection', url: '/#new-arrival' },
    ],
    slideUrl: null,
    textPosition: 'left',
    textColour: 'light',
  },
];

// A stored image is an upload name (served by the API) or, for the built-in
// cover, a path of a file in this site's public/ folder.
export const heroImageUrl = (name) => {
  if (!name) return '';
  // site file, or (admin preview) a just-picked photo / full address
  if (name.startsWith('/') || /^(blob|data|https?):/i.test(name)) return name;
  return `${process.env.NEXT_PUBLIC_API}/admin/getimage/${encodeURI(name)}`;
};

// Absolute address (for og:image).
export const absoluteImageUrl = (name) => {
  const url = heroImageUrl(name);
  return url.startsWith('/') ? `https://tahamsbd.com${url}` : url;
};

const clean = (text) => (typeof text === 'string' ? text.trim().replace(/\s+/g, ' ') : '');

// A button row left completely empty is simply no button.
const filledButtons = (buttons) => (buttons || []).filter((b) => clean(b.text) || (b.url || '').trim());

const checkLink = (value) => {
  if (value.length > URL_MAX) return `Link must be at most ${URL_MAX} characters.`;
  if (!classifyLink(value)) {
    return 'Enter a page on this site (starting with /) or a full address starting with https://.';
  }
  return null;
};

// Same checks as the backend. Returns { field: message }; empty when fine.
// Button errors are keyed button0Text, button0Url, button1Text, ...
export const validateSlideForm = (form, { mode, hasDesktopImage }) => {
  const errors = {};
  const alt = clean(form.alt);
  if (!alt) errors.alt = 'Describe the photo (for blind visitors and Google).';
  else if (alt.length > ALT_MAX) errors.alt = `At most ${ALT_MAX} characters.`;

  if (clean(form.eyebrow).length > EYEBROW_MAX) errors.eyebrow = `At most ${EYEBROW_MAX} characters.`;
  if (clean(form.heading).length > HEADING_MAX) errors.heading = `At most ${HEADING_MAX} characters.`;
  if (clean(form.subheading).length > SUBHEADING_MAX) errors.subheading = `At most ${SUBHEADING_MAX} characters.`;

  if (form.linkMode === 'buttons') {
    form.buttons.forEach((b, i) => {
      if (!clean(b.text) && !(b.url || '').trim()) return; // empty row = no button
      const text = clean(b.text);
      const url = (b.url || '').trim();
      if (!text) errors[`button${i}Text`] = 'Write the button text.';
      else if (text.length > BUTTON_TEXT_MAX) errors[`button${i}Text`] = `At most ${BUTTON_TEXT_MAX} characters.`;
      if (!url) errors[`button${i}Url`] = 'Where does the button go?';
      else {
        const problem = checkLink(url);
        if (problem) errors[`button${i}Url`] = problem;
      }
    });
  } else if (form.linkMode === 'slide') {
    const url = (form.slideUrl || '').trim();
    if (!url) errors.slideUrl = 'Where does a click on the slide go?';
    else {
      const problem = checkLink(url);
      if (problem) errors.slideUrl = problem;
    }
  }

  if (mode === 'create' && !hasDesktopImage) errors.desktopImage = 'Choose a photo for computers.';
  return errors;
};

// The form's values as the backend expects them (multipart fields).
export const slideFormFields = (form) => {
  const buttons =
    form.linkMode === 'buttons'
      ? filledButtons(form.buttons).map((b) => ({ text: clean(b.text), url: b.url.trim() }))
      : [];
  return {
    alt: clean(form.alt),
    eyebrow: clean(form.eyebrow),
    heading: clean(form.heading),
    subheading: clean(form.subheading),
    buttons: JSON.stringify(buttons),
    slideUrl: form.linkMode === 'slide' ? form.slideUrl.trim() : '',
    textPosition: form.textPosition,
    textColour: form.textColour,
    enabled: String(!!form.enabled),
  };
};

// A slide as the storefront component draws it, from the form (for the
// live preview in the admin page).
export const slideFromForm = (form, images) => ({
  id: 'preview',
  desktopImage: images.desktop,
  mobileImage: images.mobile,
  alt: clean(form.alt),
  eyebrow: clean(form.eyebrow),
  heading: clean(form.heading),
  subheading: clean(form.subheading),
  buttons:
    form.linkMode === 'buttons'
      ? filledButtons(form.buttons).map((b) => ({ text: clean(b.text) || 'Button', url: b.url.trim() }))
      : [],
  slideUrl: form.linkMode === 'slide' ? form.slideUrl.trim() : null,
  textPosition: form.textPosition,
  textColour: form.textColour,
});

// Reads a chosen photo's pixel size.
export const readImageSize = (file) =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      resolve(null);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });

// Advice on a photo's size and shape: { error } blocks saving (far too
// small), { warning } is shown but allowed (wrong shape gets cropped).
export const judgeImageSize = (size, kind) => {
  if (!size) return { error: 'This photo could not be read. Try another file.' };
  const spec = kind === 'mobile' ? MOBILE_SIZE : DESKTOP_SIZE;
  const label = kind === 'mobile' ? 'phone' : 'computer';
  if (size.width < spec.minWidth) {
    return {
      error: `This photo is only ${size.width} px wide; a ${label} photo needs at least ${spec.minWidth} px (best ${spec.width} × ${spec.height}).`,
    };
  }
  const ratio = size.width / size.height;
  if (Math.abs(ratio - spec.ratio) / spec.ratio > 0.25) {
    const shape = kind === 'mobile' ? 'upright (portrait)' : 'wide (landscape)';
    return {
      warning: `This photo is ${size.width} × ${size.height}. A ${label} photo works best ${shape}, about ${spec.width} × ${spec.height}: the edges of this one will be cut off. Check the preview.`,
    };
  }
  return {};
};
