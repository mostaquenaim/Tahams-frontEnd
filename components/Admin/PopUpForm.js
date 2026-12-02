import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FiClock, FiRefreshCw } from 'react-icons/fi';
import useAxiosSecure from '../../Hooks/useAxiosSecure';
import { LIVE_POP_UP_KEY, POP_UPS_KEY } from '../../Hooks/usePopUps';
import { StorePopUpCard } from '../Home/StorePopUp';
import {
  bdInputToIso,
  bdInputToMs,
  formatBd,
  formatBdClock,
  formatDuration,
  toBdInput,
  useNow,
} from '../../utils/bdTime';
import { TITLE_MAX, popUpImageUrl, validatePopUpForm } from '../../utils/popUpRules';
import { Alert, Field, FormActions, ImageDropzone, Thumb, getErrorMessage, useObjectUrls } from './AdminForm';
import { Button, Checkbox, Input } from './AdminUI';

// Create / edit form for a storefront pop-up. Every time is Bangladesh time
// (utils/bdTime), sent with an explicit +06:00 offset. The backend checks
// everything again (and refuses overlapping pop-ups); its field errors are
// shown next to the matching inputs.

const DAY = 24 * 60 * 60 * 1000;
const END_PRESETS = [1, 3, 7, 30];
const FIELDS = ['title', 'url', 'startsAt', 'endsAt', 'enabled', 'image'];

const initialForm = (popUp, nowMs) =>
  popUp
    ? {
        title: popUp.title || '',
        url: popUp.url || '',
        startsAt: toBdInput(popUp.startsAt),
        endsAt: toBdInput(popUp.endsAt),
        enabled: !!popUp.enabled,
      }
    : {
        title: '',
        url: '',
        startsAt: toBdInput(nowMs),
        endsAt: toBdInput(nowMs + 7 * DAY),
        enabled: true,
      };

export default function PopUpForm({ mode, popUp, clockOffset = 0, onSaved, onReload }) {
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const now = useNow(clockOffset, 15 * 1000);

  const [form, setForm] = useState(() => initialForm(popUp, Date.now() + clockOffset));
  // The version this form was opened from. Fixed on purpose: if someone else
  // saves meanwhile (the list refetches), saving must be refused, not
  // silently overwrite their change.
  const [baseVersion] = useState(() => popUp?.version);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [staleVersion, setStaleVersion] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview] = useObjectUrls(files);

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    setFormError('');
  };

  const start = bdInputToMs(form.startsAt);
  const end = bdInputToMs(form.endsAt);

  const startNow = () => setField('startsAt', toBdInput(Date.now() + clockOffset));
  const endAfter = (days) => {
    const base = Number.isFinite(start) ? start : Date.now() + clockOffset;
    setField('endsAt', toBdInput(base + days * DAY));
  };

  const summary = useMemo(() => {
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
    const lines = [];
    if (!form.enabled) {
      lines.push('Off: it will not show on the storefront until you turn it on.');
    } else if (end <= now) {
      lines.push(`This window ended ${formatDuration(now - end)} ago.`);
    } else if (start <= now) {
      lines.push(`Shows on the storefront as soon as you save, for ${formatDuration(end - now)} (until ${formatBd(end)}).`);
    } else {
      lines.push(`Starts in ${formatDuration(start - now)}, at ${formatBd(start)}.`);
      lines.push(`Shows for ${formatDuration(end - start)}, until ${formatBd(end)}.`);
    }
    return lines;
  }, [start, end, now, form.enabled]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const nowMs = Date.now() + clockOffset;
    const found = validatePopUpForm(form, { mode, nowMs, hasImage: files.length > 0 });
    setErrors(found);
    setStaleVersion(false);
    if (Object.keys(found).length) {
      setFormError('Please fix the highlighted fields.');
      return;
    }

    const data = new FormData();
    data.append('title', form.title.trim().replace(/\s+/g, ' '));
    data.append('url', form.url.trim());
    data.append('startsAt', bdInputToIso(form.startsAt));
    data.append('endsAt', bdInputToIso(form.endsAt));
    data.append('enabled', String(form.enabled));
    if (mode === 'edit') data.append('version', String(baseVersion));
    if (files[0]) data.append('image', files[0]);

    setSaving(true);
    setFormError('');
    try {
      const res =
        mode === 'edit'
          ? await axiosSecure.put(`/admin/pop-ups/${popUp.id}`, data)
          : await axiosSecure.post('/admin/pop-ups', data);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: POP_UPS_KEY }),
        queryClient.invalidateQueries({ queryKey: LIVE_POP_UP_KEY }),
      ]);
      onSaved?.(res.data?.popUp);
    } catch (err) {
      const body = err?.response?.data || {};
      const status = err?.response?.status;
      if (body.code === 'stale_version') setStaleVersion(true);
      const fieldErrors = {};
      if (body.fields && typeof body.fields === 'object') {
        for (const key of FIELDS) if (body.fields[key]) fieldErrors[key] = body.fields[key];
      }
      if (status === 413) fieldErrors.image = 'That image is too large. Use one under 5MB.';
      setErrors(fieldErrors);
      setFormError(
        status === 413
          ? 'That image is too large. Use one under 5MB.'
          : getErrorMessage(err, mode === 'edit' ? 'Could not save the pop-up.' : 'Could not create the pop-up.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const currentImage = mode === 'edit' ? popUpImageUrl(popUp?.filename) : '';

  return (
    <form onSubmit={handleSubmit} noValidate className="min-w-0 max-w-full rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="min-w-0 space-y-5 p-4 sm:p-5">
        <div className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
          <FiClock className="h-3.5 w-3.5 shrink-0" />
          <span>
            All times are <strong>Bangladesh time (GMT+6)</strong>. It is now{' '}
            <strong className="tabular-nums">{formatBdClock(now)}</strong>.
          </span>
        </div>

        <Field
          label="Title"
          htmlFor="popup-title"
          required
          hint="For your own reference in the admin panel. Customers see it as the image's alt text."
          error={errors.title}
        >
          <Input
            id="popup-title"
            value={form.title}
            maxLength={TITLE_MAX}
            onChange={(e) => setField('title', e.target.value)}
            placeholder="e.g. Eid Sale 2026"
            className="w-full"
          />
        </Field>

        <Field
          label="Link"
          htmlFor="popup-url"
          optional
          hint="Where a click on the pop-up goes: a page on this site (/categories/eid) or a full address (https://...). Leave empty for no link."
          error={errors.url}
        >
          <Input
            id="popup-url"
            value={form.url}
            onChange={(e) => setField('url', e.target.value)}
            placeholder="/categories/eid"
            className="w-full"
            inputMode="url"
            autoComplete="off"
          />
        </Field>

        {/* min-w-0 everywhere: date inputs have a wide built-in minimum that
            would otherwise push the form wider than a phone screen. */}
        <div className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Starts" htmlFor="popup-start" required error={errors.startsAt} className="min-w-0">
            <Input
              id="popup-start"
              type="datetime-local"
              step={60}
              value={form.startsAt}
              onChange={(e) => setField('startsAt', e.target.value)}
              className="w-full min-w-0 max-w-full"
            />
            <div className="mt-1.5">
              <Button size="sm" variant="ghost" onClick={startNow}>
                Start now
              </Button>
            </div>
          </Field>
          <Field label="Ends" htmlFor="popup-end" required error={errors.endsAt} className="min-w-0">
            <Input
              id="popup-end"
              type="datetime-local"
              step={60}
              value={form.endsAt}
              onChange={(e) => setField('endsAt', e.target.value)}
              className="w-full min-w-0 max-w-full"
            />
            <div className="mt-1.5 flex flex-wrap gap-1">
              {END_PRESETS.map((days) => (
                <Button key={days} size="sm" variant="ghost" onClick={() => endAfter(days)}>
                  {days === 1 ? '1 day' : `${days} days`}
                </Button>
              ))}
            </div>
          </Field>
        </div>

        {/* Not CheckboxField: that one never wraps, which overflows on phones. */}
        <label className="flex max-w-full cursor-pointer select-none items-start gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 shadow-sm transition-colors hover:bg-gray-50 sm:inline-flex">
          <Checkbox
            className="mt-0.5 shrink-0"
            checked={form.enabled}
            onChange={(e) => setField('enabled', e.target.checked)}
          />
          <span className="min-w-0">Show on the storefront during these times</span>
        </label>

        {summary && (
          <Alert tone={!form.enabled || end <= now ? 'warning' : 'info'}>
            {summary.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </Alert>
        )}

        <Field
          label="Image"
          htmlFor="popup-image"
          required={mode === 'create'}
          hint={mode === 'edit' ? 'Choose a new image only if you want to replace the current one.' : undefined}
          error={errors.image}
        >
          {mode === 'edit' && files.length === 0 && currentImage && (
            <div className="mb-3 flex items-center gap-3">
              <Thumb src={currentImage} alt={popUp.title} fit="contain" className="h-20 w-20" />
              <span className="text-xs text-gray-500">Current image</span>
            </div>
          )}
          <ImageDropzone
            id="popup-image"
            files={files}
            onChange={(next) => {
              setFiles(next);
              setErrors((prev) => ({ ...prev, image: undefined }));
            }}
            onInvalid={(message) => setErrors((prev) => ({ ...prev, image: message }))}
            error={errors.image}
            label={mode === 'edit' ? 'Click to choose a new image' : undefined}
          />
        </Field>

        {(preview || currentImage) && (
          <div>
            <p className="mb-2 text-sm font-medium text-gray-700">Preview</p>
            <div className="rounded-lg bg-black/75 p-6">
              <StorePopUpCard title={form.title} imageSrc={preview || currentImage} url={form.url} preview />
            </div>
          </div>
        )}

        <Alert tone="danger">
          {formError && (
            <>
              <p>{formError}</p>
              {staleVersion && onReload && (
                <Button size="sm" className="mt-2" icon={<FiRefreshCw />} onClick={onReload}>
                  Reload latest version
                </Button>
              )}
            </>
          )}
        </Alert>
      </div>

      <FormActions>
        <Button href="/admin/edit/update-pop-up" variant="ghost">
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          {saving ? 'Saving...' : mode === 'edit' ? 'Save changes' : 'Create pop-up'}
        </Button>
      </FormActions>
    </form>
  );
}
