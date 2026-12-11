import { useEffect, useRef, useState } from 'react';
import imageCompression from 'browser-image-compression';
import { FiMonitor, FiPlus, FiRefreshCw, FiSmartphone, FiTrash2 } from 'react-icons/fi';
import useAxiosSecure from '../../Hooks/useAxiosSecure';
import { HeroSlide } from '../Home/HeroSlider';
import {
  ALT_MAX,
  BUTTON_TEXT_MAX,
  DESKTOP_SIZE,
  EYEBROW_MAX,
  HEADING_MAX,
  MAX_BUTTONS,
  MOBILE_SIZE,
  SUBHEADING_MAX,
  heroImageUrl,
  judgeImageSize,
  readImageSize,
  slideFormFields,
  slideFromForm,
  validateSlideForm,
} from '../../utils/heroSlideRules';
import { Alert, Field, FormActions, ImageDropzone, getErrorMessage, useObjectUrls } from './AdminForm';
import { Button, Checkbox, Input, Textarea, cx } from './AdminUI';

// Create / edit one slide of the home-page photo slider. The preview on the
// right is the storefront's own slide component, drawn at real size and
// scaled down, so admins see exactly what customers will see. The backend
// checks everything again; its field errors show next to the inputs.

const FIELDS = ['alt', 'eyebrow', 'heading', 'subheading', 'buttons', 'slideUrl', 'textPosition', 'textColour', 'enabled', 'desktopImage', 'mobileImage'];

const initialForm = (slide) => ({
  alt: slide?.alt || '',
  eyebrow: slide?.eyebrow || '',
  heading: slide?.heading || '',
  subheading: slide?.subheading || '',
  linkMode: slide?.buttons?.length ? 'buttons' : slide?.slideUrl ? 'slide' : slide ? 'none' : 'buttons',
  // empty row: the grey placeholders show an example; left empty = no button
  buttons: slide?.buttons?.length ? slide.buttons.map((b) => ({ ...b })) : [{ text: '', url: '' }],
  slideUrl: slide?.slideUrl || '',
  textPosition: slide?.textPosition || 'left',
  textColour: slide?.textColour || 'light',
  enabled: slide ? !!slide.enabled : true,
});

// Smaller files load faster for customers. GIFs are left alone (animation).
async function optimise(file, kind) {
  if (file.type === 'image/gif') return file;
  const spec = kind === 'mobile' ? MOBILE_SIZE : DESKTOP_SIZE;
  try {
    const out = await imageCompression(file, {
      maxWidthOrHeight: Math.max(spec.width, spec.height),
      maxSizeMB: kind === 'mobile' ? 0.5 : 0.9,
      initialQuality: 0.85,
      useWebWorker: true,
    });
    if (out.size >= file.size) return file;
    return new File([out], file.name, { type: out.type, lastModified: Date.now() });
  } catch {
    return file; // the original still uploads; the backend checks its size
  }
}

// Draws children at a fixed "real" size and scales it to the available width.
function ScaledFrame({ width, height, maxWidth, children }) {
  const ref = useRef(null);
  const [scale, setScale] = useState(0.4);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={ref} className="mx-auto w-full" style={{ maxWidth }}>
      <div className="relative overflow-hidden rounded-lg border border-gray-200 bg-neutral-900" style={{ height: height * scale }}>
        <div className="absolute left-0 top-0" style={{ width, height, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          {children}
        </div>
      </div>
    </div>
  );
}

function Segmented({ value, onChange, options, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/20',
            value === o.value ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// One photo picker: checks size/shape, optimises, reports advice.
function PhotoField({ id, kind, label, required, optional, hint, files, setFiles, error, setError, current, onBusy }) {
  const [advice, setAdvice] = useState(null);
  const pick = async (next) => {
    setError(undefined);
    setAdvice(null);
    if (!next.length) {
      setFiles([]);
      return;
    }
    onBusy(true);
    try {
      const size = await readImageSize(next[0]);
      const judged = judgeImageSize(size, kind);
      if (judged.error) {
        setError(judged.error);
        setFiles([]);
        return;
      }
      setAdvice(judged.warning || null);
      setFiles([await optimise(next[0], kind)]);
    } finally {
      onBusy(false);
    }
  };
  return (
    <Field label={label} htmlFor={id} required={required} optional={optional} hint={hint} error={error}>
      {files.length === 0 && current && (
        <div className="mb-2 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={current} alt="" className={cx('rounded border border-gray-200 object-cover', kind === 'mobile' ? 'h-20 w-16' : 'h-16 w-36')} />
          <span className="text-xs text-gray-500">Current photo</span>
        </div>
      )}
      <ImageDropzone
        id={id}
        files={files}
        maxMb={25}
        onChange={pick}
        onInvalid={(message) => setError(message)}
        error={error}
        label={current ? 'Click to choose a new photo' : 'Click to choose a photo'}
      />
      {advice && <Alert tone="warning" className="mt-2">{advice}</Alert>}
    </Field>
  );
}

export default function HeroSlideForm({ slide, onSaved, onCancel, onReload }) {
  const mode = slide ? 'edit' : 'create';
  const axiosSecure = useAxiosSecure();
  const [form, setForm] = useState(() => initialForm(slide));
  const [baseVersion] = useState(() => slide?.version);
  const [desktopFiles, setDesktopFiles] = useState([]);
  const [mobileFiles, setMobileFiles] = useState([]);
  const [removeMobile, setRemoveMobile] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [staleVersion, setStaleVersion] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(0);
  const [device, setDevice] = useState('desktop');
  const [desktopPreview] = useObjectUrls(desktopFiles);
  const [mobilePreview] = useObjectUrls(mobileFiles);

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    setFormError('');
  };
  const setButton = (i, key, value) => {
    setForm((prev) => ({ ...prev, buttons: prev.buttons.map((b, j) => (j === i ? { ...b, [key]: value } : b)) }));
    setErrors((prev) => ({ ...prev, [`button${i}${key === 'text' ? 'Text' : 'Url'}`]: undefined, buttons: undefined }));
  };
  const onBusy = (on) => setBusy((n) => n + (on ? 1 : -1));
  const setFieldError = (name) => (message) => setErrors((prev) => ({ ...prev, [name]: message }));

  const currentDesktop = mode === 'edit' ? heroImageUrl(slide.desktopImage) : '';
  const currentMobile = mode === 'edit' && !removeMobile ? heroImageUrl(slide.mobileImage) : '';
  const previewDesktop = desktopPreview || currentDesktop;
  const previewMobile = mobilePreview || currentMobile;
  const previewSlide = slideFromForm(form, { desktop: previewDesktop, mobile: previewMobile || null });

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving || busy) return;
    const found = validateSlideForm(form, { mode, hasDesktopImage: desktopFiles.length > 0 });
    setErrors(found);
    setStaleVersion(false);
    if (Object.keys(found).length) {
      setFormError('Please fix the highlighted fields.');
      return;
    }

    const data = new FormData();
    for (const [k, v] of Object.entries(slideFormFields(form))) data.append(k, v);
    if (mode === 'edit') {
      data.append('version', String(baseVersion));
      if (removeMobile && !mobileFiles.length) data.append('removeMobileImage', 'true');
    }
    if (desktopFiles[0]) data.append('desktopImage', desktopFiles[0]);
    if (mobileFiles[0]) data.append('mobileImage', mobileFiles[0]);

    setSaving(true);
    setFormError('');
    try {
      const res =
        mode === 'edit'
          ? await axiosSecure.put(`/admin/hero-slides/${slide.id}`, data)
          : await axiosSecure.post('/admin/hero-slides', data);
      onSaved?.(res.data?.slide);
    } catch (err) {
      const body = err?.response?.data || {};
      const status = err?.response?.status;
      if (body.code === 'stale_version') setStaleVersion(true);
      const fieldErrors = {};
      if (body.fields && typeof body.fields === 'object') {
        for (const key of FIELDS) if (body.fields[key]) fieldErrors[key] = body.fields[key];
      }
      setErrors(fieldErrors);
      setFormError(
        status === 413
          ? 'A photo is too large (limit 8 MB). Try a smaller photo.'
          : getErrorMessage(err, mode === 'edit' ? 'Could not save the slide.' : 'Could not create the slide.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const textInputs = [
    { name: 'eyebrow', label: 'Small top line', max: EYEBROW_MAX, placeholder: 'e.g. New season' },
    { name: 'heading', label: 'Heading', max: HEADING_MAX, placeholder: 'e.g. Winter 26' },
  ];

  return (
    <form onSubmit={handleSubmit} noValidate className="min-w-0 rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="grid min-w-0 gap-6 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* ---------------- fields ---------------- */}
        <div className="min-w-0 space-y-5">
          <PhotoField
            id="hero-desktop"
            kind="desktop"
            label="Photo for computers"
            required={mode === 'create'}
            hint={`Wide photo, best ${DESKTOP_SIZE.width} × ${DESKTOP_SIZE.height} px. The middle is kept; edges may be cut on some screens.`}
            files={desktopFiles}
            setFiles={(f) => setDesktopFiles(f)}
            error={errors.desktopImage}
            setError={setFieldError('desktopImage')}
            current={currentDesktop}
            onBusy={onBusy}
          />
          <PhotoField
            id="hero-mobile"
            kind="mobile"
            label="Photo for phones"
            optional
            hint={`Upright photo, best ${MOBILE_SIZE.width} × ${MOBILE_SIZE.height} px. Without one, phones show the computer photo, cropped.`}
            files={mobileFiles}
            setFiles={(f) => {
              setMobileFiles(f);
              if (f.length) setRemoveMobile(false);
            }}
            error={errors.mobileImage}
            setError={setFieldError('mobileImage')}
            current={currentMobile}
            onBusy={onBusy}
          />
          {mode === 'edit' && slide.mobileImage && !mobileFiles.length && (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
              <Checkbox checked={removeMobile} onChange={(e) => setRemoveMobile(e.target.checked)} />
              Remove the phone photo (phones then show the computer photo)
            </label>
          )}

          <Field
            label="Photo description"
            htmlFor="hero-alt"
            required
            hint="What the photo shows, in a few words. Read aloud to blind visitors and used by Google; not shown on the slide."
            error={errors.alt}
          >
            <Input id="hero-alt" value={form.alt} maxLength={ALT_MAX} onChange={(e) => setField('alt', e.target.value)} placeholder="e.g. Two men in black winter hoodies" className="w-full" />
          </Field>

          <div className="grid min-w-0 gap-5 sm:grid-cols-2">
            {textInputs.map((t) => (
              <Field key={t.name} label={t.label} htmlFor={`hero-${t.name}`} optional error={errors[t.name]}>
                <Input id={`hero-${t.name}`} value={form[t.name]} maxLength={t.max} onChange={(e) => setField(t.name, e.target.value)} placeholder={t.placeholder} className="w-full" />
              </Field>
            ))}
          </div>
          <Field label="Subheading" htmlFor="hero-subheading" optional error={errors.subheading}>
            <Textarea id="hero-subheading" rows={2} value={form.subheading} maxLength={SUBHEADING_MAX} onChange={(e) => setField('subheading', e.target.value)} placeholder="One short sentence." className="w-full" />
          </Field>

          <div className="space-y-3">
            <p className="text-sm font-medium text-gray-700">Where a click goes</p>
            <Segmented
              label="Where a click goes"
              value={form.linkMode}
              onChange={(v) => {
                setField('linkMode', v);
                if (v === 'buttons' && !form.buttons.length) {
                  setForm((prev) => ({ ...prev, buttons: [{ text: '', url: '' }] }));
                }
                setErrors((prev) => ({ ...prev, slideUrl: undefined, buttons: undefined }));
              }}
              options={[
                { value: 'buttons', label: 'Buttons' },
                { value: 'slide', label: 'Whole slide' },
                { value: 'none', label: 'No link' },
              ]}
            />
            {form.linkMode === 'buttons' && (
              <div className="space-y-3">
                {form.buttons.map((b, i) => (
                  <div key={i} className="grid min-w-0 grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_auto] items-start gap-2">
                    <Field error={errors[`button${i}Text`]}>
                      <Input aria-label={`Button ${i + 1} text`} value={b.text} maxLength={BUTTON_TEXT_MAX} onChange={(e) => setButton(i, 'text', e.target.value)} placeholder={i === 0 ? 'Shop now' : 'Customize Now'} className="w-full" />
                    </Field>
                    <Field error={errors[`button${i}Url`]}>
                      <Input aria-label={`Button ${i + 1} link`} value={b.url} onChange={(e) => setButton(i, 'url', e.target.value)} placeholder={i === 0 ? '/categories/men' : '/customize-tee'} inputMode="url" autoComplete="off" className="w-full" />
                    </Field>
                    <Button
                      variant="ghost-danger"
                      size="md"
                      icon={<FiTrash2 />}
                      aria-label={`Remove button ${i + 1}`}
                      onClick={() =>
                        setForm((prev) => {
                          const buttons = prev.buttons.filter((_, j) => j !== i);
                          return { ...prev, buttons, linkMode: buttons.length ? 'buttons' : 'none' };
                        })
                      }
                    />
                  </div>
                ))}
                <p className="text-xs text-gray-500">
                  Text, then the link: a page on this site (/customize-tee) or a full address (https://...). The first button is solid, the second outlined.
                </p>
                {errors.buttons && <p className="text-xs text-red-600">{errors.buttons}</p>}
                {form.buttons.length < MAX_BUTTONS && (
                  <Button size="sm" icon={<FiPlus />} onClick={() => setForm((prev) => ({ ...prev, buttons: [...prev.buttons, { text: '', url: '' }] }))}>
                    {form.buttons.length ? 'Add a second button' : 'Add a button'}
                  </Button>
                )}
              </div>
            )}
            {form.linkMode === 'slide' && (
              <Field htmlFor="hero-slide-url" hint="A click anywhere on the slide opens this page." error={errors.slideUrl}>
                <Input id="hero-slide-url" value={form.slideUrl} onChange={(e) => setField('slideUrl', e.target.value)} placeholder="/categories/winter-26" inputMode="url" autoComplete="off" className="w-full" />
              </Field>
            )}
          </div>

          <div className="flex flex-wrap gap-6">
            <div>
              <p className="mb-1.5 text-sm font-medium text-gray-700">Text position</p>
              <Segmented
                label="Text position"
                value={form.textPosition}
                onChange={(v) => setField('textPosition', v)}
                options={[
                  { value: 'left', label: 'Left' },
                  { value: 'center', label: 'Centre' },
                  { value: 'right', label: 'Right' },
                ]}
              />
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium text-gray-700">Text colour</p>
              <Segmented
                label="Text colour"
                value={form.textColour}
                onChange={(v) => setField('textColour', v)}
                options={[
                  { value: 'light', label: 'White (dark photos)' },
                  { value: 'dark', label: 'Black (light photos)' },
                ]}
              />
            </div>
          </div>

          <label className="flex max-w-full cursor-pointer select-none items-start gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 shadow-sm transition-colors hover:bg-gray-50 sm:inline-flex">
            <Checkbox className="mt-0.5 shrink-0" checked={form.enabled} onChange={(e) => setField('enabled', e.target.checked)} />
            <span className="min-w-0">Show on the home page</span>
          </label>
          {errors.enabled && <p className="text-xs text-red-600">{errors.enabled}</p>}
        </div>

        {/* ---------------- preview ---------------- */}
        <div className="min-w-0 lg:sticky lg:top-4 lg:self-start">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-gray-700">Preview</p>
            <Segmented
              label="Preview on"
              value={device}
              onChange={setDevice}
              options={[
                { value: 'desktop', label: <span className="inline-flex items-center gap-1"><FiMonitor /> Computer</span> },
                { value: 'mobile', label: <span className="inline-flex items-center gap-1"><FiSmartphone /> Phone</span> },
              ]}
            />
          </div>
          {device === 'desktop' ? (
            <ScaledFrame width={1440} height={620}>
              <HeroSlide slide={previewSlide} preview />
            </ScaledFrame>
          ) : (
            <ScaledFrame width={390} height={490} maxWidth={300}>
              <HeroSlide slide={{ ...previewSlide, mobileImage: previewSlide.mobileImage || previewSlide.desktopImage }} preview forceMobile />
            </ScaledFrame>
          )}
          <p className="mt-2 text-xs text-gray-500">
            {busy ? 'Optimising the photo…' : 'Changes show on the home page within about a minute of saving.'}
          </p>
        </div>
      </div>

      <div className="px-4 pb-4 sm:px-5">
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
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving} disabled={busy > 0}>
          {saving ? 'Saving...' : mode === 'edit' ? 'Save changes' : 'Create slide'}
        </Button>
      </FormActions>
    </form>
  );
}
