import { useEffect, useState } from 'react';

// Bangladesh time helpers. Every admin date/time input and label goes through
// these, so what an admin types and sees is always Bangladesh time,
// whatever time zone their computer is set to.
//
// Bangladesh is UTC+6 all year (no daylight saving since 2009), so a fixed
// +06:00 offset is exact. Times are sent to the backend as ISO 8601 WITH that
// offset; the backend refuses times without one.

export const BD_TIME_ZONE = 'Asia/Dhaka';
export const BD_OFFSET = '+06:00';
const BD_OFFSET_MS = 6 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const INPUT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

// "2026-11-27T17:00" (a datetime-local value, meant as Bangladesh time)
// -> "2026-11-27T17:00+06:00", or null if it isn't a real date and time.
export const bdInputToIso = (value) => {
  const m = INPUT_RE.exec(String(value || ''));
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  if (mo < 1 || mo > 12 || h > 23 || mi > 59) return null;
  if (d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) return null;
  return `${value}${BD_OFFSET}`;
};

// datetime-local value -> epoch ms (NaN if invalid).
export const bdInputToMs = (value) => {
  const iso = bdInputToIso(value);
  return iso ? Date.parse(iso) : NaN;
};

// Instant (ISO string, Date or ms) -> datetime-local value in Bangladesh time.
export const toBdInput = (instant) => {
  const ms = instant instanceof Date ? instant.getTime() : typeof instant === 'number' ? instant : Date.parse(instant);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms + BD_OFFSET_MS).toISOString().slice(0, 16);
};

const DATE_TIME = new Intl.DateTimeFormat('en-GB', {
  timeZone: BD_TIME_ZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
const CLOCK = new Intl.DateTimeFormat('en-GB', {
  timeZone: BD_TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

// "27 Nov 2026, 5:00 pm" (Bangladesh time). '—' for missing/invalid.
export const formatBd = (instant) => {
  const ms = instant instanceof Date ? instant.getTime() : typeof instant === 'number' ? instant : Date.parse(instant);
  return Number.isFinite(ms) ? DATE_TIME.format(ms) : '—';
};

export const formatBdClock = (ms) => CLOCK.format(ms);

// 3 days 4 h / 2 h 15 min / 45 min / less than a minute
export const formatDuration = (ms) => {
  if (!Number.isFinite(ms)) return '';
  const abs = Math.abs(ms);
  if (abs < MINUTE) return 'less than a minute';
  const days = Math.floor(abs / DAY);
  const hours = Math.floor((abs % DAY) / HOUR);
  const minutes = Math.floor((abs % HOUR) / MINUTE);
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (days > 0) return hours ? `${plural(days, 'day')} ${hours} h` : plural(days, 'day');
  if (hours > 0) return minutes ? `${hours} h ${minutes} min` : `${hours} h`;
  return `${minutes} min`;
};

// The backend's clock as seen from this browser. `serverNow` (ISO) comes with
// every pop-up response; the offset corrects a computer clock that is wrong.
export const clockOffsetFrom = (serverNow, receivedAt = Date.now()) => {
  const server = Date.parse(serverNow);
  return Number.isFinite(server) ? server - receivedAt : 0;
};

// Re-renders every `tickMs` and returns the corrected "now" in ms.
export function useNow(offsetMs = 0, tickMs = 1000) {
  const [now, setNow] = useState(() => Date.now() + offsetMs);
  useEffect(() => {
    setNow(Date.now() + offsetMs);
    const id = setInterval(() => setNow(Date.now() + offsetMs), tickMs);
    return () => clearInterval(id);
  }, [offsetMs, tickMs]);
  return now;
}
