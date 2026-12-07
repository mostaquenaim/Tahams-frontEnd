// Colours, sizes and fabrics (admin "Manage attributes"). Mirrors the
// backend's rules (Tahams-backend src/Admin/attributes/attribute-rules.ts),
// which decide; these only give feedback while typing.
//
//   - names are trimmed, inner spaces collapsed, at most 50 characters
//   - no two of one kind share a name, whatever the capitals
//   - no two colours share a colour code
//   - anything a product uses can't be deleted

export const ATTRIBUTE_TABS = [
  { value: 'colors', label: 'Colours', one: 'colour', many: 'colours' },
  { value: 'sizes', label: 'Sizes', one: 'size', many: 'sizes' },
  { value: 'fabrics', label: 'Fabrics', one: 'fabric', many: 'fabrics' },
];

export const kindInfo = (kind) =>
  ATTRIBUTE_TABS.find((t) => t.value === kind) || ATTRIBUTE_TABS[0];

export const MAX_NAME_LENGTH = 50;

export const cleanName = (v) =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';

export const nameKey = (v) => cleanName(v).toLowerCase();

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** "#1a2b3c" / "abc" -> "#1A2B3C" / "#AABBCC"; null when not a colour code. */
export const normalizeColorCode = (v) => {
  const m = HEX.exec(String(v ?? '').trim());
  if (!m) return null;
  const hex = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  return `#${hex.toUpperCase()}`;
};

export const colorCodeKey = (v) =>
  String(v ?? '').trim().replace(/^#/, '').toLowerCase();

/**
 * Form errors: { name?, colorCode? }. `rows`: the list already loaded (for
 * duplicates); `editing`: the row being edited, or null when adding.
 */
export function attributeErrors(kind, { name, colorCode }, rows = [], editing = null) {
  const { one } = kindInfo(kind);
  const errors = {};
  const clean = cleanName(name);
  if (!clean) errors.name = `Enter a ${one} name.`;
  else if (clean.length > MAX_NAME_LENGTH) {
    errors.name = `The name can be at most ${MAX_NAME_LENGTH} characters.`;
  } else if (!editing || nameKey(clean) !== nameKey(editing.name)) {
    const taken = rows.find((r) => r.id !== editing?.id && nameKey(r.name) === nameKey(clean));
    if (taken) {
      errors.name = `There is already a ${one} called "${taken.name}" (names must differ, whatever the capitals).`;
    }
  }
  if (kind === 'colors') {
    const unchanged = editing && String(colorCode ?? '').trim() === editing.colorCode;
    const code = unchanged ? editing.colorCode : normalizeColorCode(colorCode);
    if (!String(colorCode ?? '').trim()) errors.colorCode = 'Pick the colour.';
    else if (!code) errors.colorCode = 'Use a colour code like #1A2B3C.';
    else if (!editing || colorCodeKey(code) !== colorCodeKey(editing.colorCode)) {
      const taken = rows.find(
        (r) => r.id !== editing?.id && colorCodeKey(r.colorCode) === colorCodeKey(code),
      );
      if (taken) errors.colorCode = `"${taken.name}" already has this colour code.`;
    }
  }
  return errors;
}

/** Rows whose name another row of the list also has (saved before the check). */
export const duplicateIds = (rows = []) => {
  const seen = new Map();
  rows.forEach((r) => {
    const k = nameKey(r.name);
    seen.set(k, [...(seen.get(k) || []), r.id]);
  });
  return new Set([...seen.values()].filter((ids) => ids.length > 1).flat());
};

export const productsLabel = (n) => `${n} product${n === 1 ? '' : 's'}`;
