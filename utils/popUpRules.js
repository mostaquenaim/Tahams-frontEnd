import { bdInputToMs, formatBd } from './bdTime';

// Mirror of the backend's pop-up rules (Tahams-backend
// src/Admin/pop-ups/pop-up-rules.ts), used for instant feedback in the
// admin form. The backend checks everything again and is the authority:
//   LIVE = enabled AND startsAt <= now < endsAt     (now = server clock)
// and two pop-ups that are on can never overlap.

export const TITLE_MAX = 80;
export const URL_MAX = 500;
export const MAX_RUN_DAYS = 366;
const MINUTE = 60 * 1000;

export const STATUS = {
  live: { label: 'Live now', tone: 'success' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  ended: { label: 'Ended', tone: 'neutral' },
  off: { label: 'Off', tone: 'warning' },
};

export const statusAt = (p, nowMs) => {
  const start = Date.parse(p?.startsAt);
  const end = Date.parse(p?.endsAt);
  if (!p?.enabled || !Number.isFinite(start) || !Number.isFinite(end)) return 'off';
  if (nowMs < start) return 'scheduled';
  if (nowMs >= end) return 'ended';
  return 'live';
};

export const popUpImageUrl = (filename) =>
  filename ? `${process.env.NEXT_PUBLIC_API}/admin/getimage/${encodeURI(filename)}` : '';

// A link on this site ("/categories/eid") stays in the tab; anything else is
// a full http(s) address. Returns null for anything unsafe or malformed.
export const classifyLink = (url) => {
  const value = typeof url === 'string' ? url.trim() : '';
  if (!value) return null;
  if (/[\s\\]/.test(value)) return null;
  if (value.startsWith('/')) return value.startsWith('//') ? null : { href: value, internal: true };
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return { href: parsed.href, internal: false };
  } catch {
    return null;
  }
};

// Same checks as the backend. `form` holds datetime-local values (Bangladesh
// time). Returns { field: message } - empty when everything is fine.
export const validatePopUpForm = (form, { mode, nowMs, hasImage }) => {
  const errors = {};
  const title = form.title.trim().replace(/\s+/g, ' ');
  if (!title) errors.title = 'Title is required.';
  else if (title.length > TITLE_MAX) errors.title = `Title must be at most ${TITLE_MAX} characters.`;

  const url = form.url.trim();
  if (url) {
    if (url.length > URL_MAX) errors.url = `Link must be at most ${URL_MAX} characters.`;
    else if (!classifyLink(url)) {
      errors.url = 'Enter a page on this site (starting with /) or a full address starting with https://.';
    }
  }

  const start = bdInputToMs(form.startsAt);
  const end = bdInputToMs(form.endsAt);
  if (!Number.isFinite(start)) errors.startsAt = 'Choose a start date and time.';
  if (!Number.isFinite(end)) errors.endsAt = 'Choose an end date and time.';
  if (Number.isFinite(start) && Number.isFinite(end)) {
    if (end - start < MINUTE) errors.endsAt = 'End must be at least 1 minute after the start.';
    else if (end - start > MAX_RUN_DAYS * 24 * 60 * MINUTE) {
      errors.endsAt = `A pop-up can run for at most ${MAX_RUN_DAYS} days.`;
    } else if (end <= nowMs && (mode === 'create' || form.enabled)) {
      errors.endsAt = `This end time has already passed (it is now ${formatBd(nowMs)}). Choose a later end time${mode === 'edit' ? ', or turn the pop-up off' : ''}.`;
    }
  }

  if (mode === 'create' && !hasImage) errors.image = 'Choose an image for the pop-up.';
  return errors;
};
