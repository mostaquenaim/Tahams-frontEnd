import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FiRotateCcw } from 'react-icons/fi';
import useAxiosSecure from '../../../Hooks/useAxiosSecure';
import useAxiosPublic from '../../../Hooks/useAxiosPublic';
import useLoadSubSubCategories from '../../../Hooks/useLoadSubSubCategories';
import useLoadColors from '../../../Hooks/useLoadColors';
import useLoadSizes from '../../../Hooks/useLoadSizes';
import {
  AdminPage,
  Alert,
  Button,
  DevFillButton,
  Field,
  ImageDropzone,
  Input,
  PageHeader,
  Section,
  Textarea,
  getErrorMessage,
} from '../../../components/Admin';
import VariantsEditor from '../../../components/Admin/VariantsEditor';
import AgeBadgeField from '../../../components/Admin/AgeBadgeField';
import DisplayPriorityField, {
  displayPriorityError,
} from '../../../components/Admin/DisplayPriorityField';
import { useAgeBadgeSuggestion } from '../../../utils/storeLabels';
import DiscountWindowFields from '../../../components/Admin/DiscountWindowFields';
import { windowErrors, windowPayload } from '../../../utils/discount';
import { serverNow } from '../../../Contexts/PriceClock';
import TagInput, { splitTags } from '../../../components/Admin/TagInput';
import {
  NO_SIZE,
  emptyVariantState,
  newColour,
  validateVariants,
  variantPayload,
  variantStateFromProduct,
} from '../../../utils/variantForm';
import { uploadProductPhotos } from '../../../utils/productPhotos';
import {
  pick,
  randInt,
  randomImageFile,
  randomLabel,
  randomSentences,
} from '../../../utils/devRandom';

const MAX_ADDITIONAL_IMAGES = 10;
const MAX_IMAGE_MB = 10;

const INITIAL_FORM = {
  name: '',
  serialNo: '',
  note: '',
  vatPercentage: '',
  discountPercentage: '',
  buyingPrice: '',
  sellingPrice: '',
  description: '',
  longDescription: '',
  displayPriority: '0',
};

const DEFAULT_TAGS = ['cloth'];

const WHOLE_NUMBER = /^\d+$/;

// Order in which errors are focused when a submit fails.
const FIELD_ORDER = [
  'name',
  'serialNo',
  'vatPercentage',
  'discountPercentage',
  'discount-starts',
  'discount-ends',
  'buyingPrice',
  'sellingPrice',
  'description',
  'featured',
  'variants',
  'displayPriority',
];

// The product's own fields from a product record (for "Duplicate").
const fieldsFromProduct = (product) => {
  const form = { ...INITIAL_FORM };
  Object.keys(INITIAL_FORM).forEach((key) => {
    if (product[key] !== undefined && product[key] !== null) {
      form[key] = String(product[key]);
    }
  });
  return {
    form,
    tags: splitTags(product.tags, DEFAULT_TAGS),
    ageBadge: product.ageBadge || '',
  };
};

export default function AddProduct() {
  const axiosSecure = useAxiosSecure();
  const axiosPublic = useAxiosPublic();
  const [productTypes, , isLoadingTypes] = useLoadSubSubCategories();
  const colors = useLoadColors();
  const sizes = useLoadSizes();

  const [form, setForm] = useState(INITIAL_FORM);
  // The discount's optional start and end (datetime-local, Bangladesh time).
  const [discountWindow, setDiscountWindow] = useState({ startsAt: '', endsAt: '' });
  const [tags, setTags] = useState(DEFAULT_TAGS);
  const [featured, setFeatured] = useState([]);
  const [additional, setAdditional] = useState([]);
  const [variants, setVariants] = useState(emptyVariantState);
  const [ageBadge, setAgeBadge] = useState('');
  useAgeBadgeSuggestion(Object.keys(variants.types), productTypes, setAgeBadge);
  const [errors, setErrors] = useState({});
  const [variantErrors, setVariantErrors] = useState([]);
  const [formError, setFormError] = useState('');
  const [duplicated, setDuplicated] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // "Duplicate" on the products list stashes a product for this page; its
  // colours and sizes are loaded fresh (stock starts at 0 in the copy).
  const [duplicateSlug, setDuplicateSlug] = useState(null);
  useEffect(() => {
    let stored;
    try {
      stored = localStorage.getItem('duplicate_product_data');
      if (stored) localStorage.removeItem('duplicate_product_data');
    } catch (error) {
      return;
    }
    if (!stored) return;

    try {
      const product = JSON.parse(stored);
      const data = fieldsFromProduct(product);
      setForm(data.form);
      setTags(data.tags);
      setAgeBadge(data.ageBadge);
      setDuplicated(true);
      if (product.productId) setDuplicateSlug(product.productId);
    } catch (error) {
      console.error('Error parsing duplicate product data:', error);
    }
  }, []);

  // Wait for the sizes (their order) before building the copy.
  useEffect(() => {
    if (!duplicateSlug || sizes.length === 0) return;
    let cancelled = false;
    axiosPublic
      .get(`/admin/get-product-by-id/${encodeURIComponent(duplicateSlug)}`)
      .then(({ data }) => {
        if (!cancelled && data) {
          setVariants(variantStateFromProduct(data, sizes, { forCopy: true }));
        }
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) {
          toast.error('Could not load the colours and sizes of the copied product.');
        }
      })
      .finally(() => {
        if (!cancelled) setDuplicateSlug(null);
      });
    return () => {
      cancelled = true;
    };
  }, [duplicateSlug, sizes, axiosPublic]);

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    setFormError('');
  };

  const clearError = (name) =>
    setErrors((prev) => ({ ...prev, [name]: undefined }));

  const changeVariants = (updater) => {
    setVariants(updater);
    setVariantErrors([]);
    clearError('variants');
    setFormError('');
  };

  const handleAdditionalChange = (files) => {
    if (files.length > MAX_ADDITIONAL_IMAGES) {
      toast.error(`You can add up to ${MAX_ADDITIONAL_IMAGES} extra images.`);
      return;
    }
    setAdditional(files);
  };

  const sizeName = (k) =>
    sizes.find((s) => String(s.id) === String(k))?.name ?? k;

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = 'Product name is required.';
    if (!form.serialNo.trim()) next.serialNo = 'Serial number is required.';

    const checkNumber = (key, label, max) => {
      const value = form[key].trim();
      if (value === '') next[key] = `${label} is required.`;
      else if (!WHOLE_NUMBER.test(value)) {
        next[key] = `${label} must be a whole number.`;
      } else if (max !== undefined && Number(value) > max) {
        next[key] = `${label} can't be more than ${max}.`;
      }
    };
    checkNumber('vatPercentage', 'VAT', 100);
    checkNumber('discountPercentage', 'Discount', 100);
    checkNumber('buyingPrice', 'Buying price');
    checkNumber('sellingPrice', 'Selling price');
    const priorityError = displayPriorityError(form.displayPriority);
    if (priorityError) next.displayPriority = priorityError;

    if (!form.description.trim()) {
      next.description = 'Short description is required.';
    }
    if (featured.length === 0) next.featured = 'A featured image is required.';

    const when = windowErrors({
      discount: form.discountPercentage,
      ...discountWindow,
      now: serverNow(),
    });
    if (when.startsAt) next['discount-starts'] = when.startsAt;
    if (when.endsAt) next['discount-ends'] = when.endsAt;

    const problems = validateVariants(variants, sizeName);
    if (problems.length) next.variants = problems;
    return next;
  };

  const resetForm = () => {
    setForm(INITIAL_FORM);
    setDiscountWindow({ startsAt: '', endsAt: '' });
    setTags(DEFAULT_TAGS);
    setFeatured([]);
    setAdditional([]);
    setVariants(emptyVariantState());
    setAgeBadge('');
    setErrors({});
    setVariantErrors([]);
    setFormError('');
    setDuplicated(false);
  };

  // Development only (see DevFillButton). Fills every required field, picks
  // one or two colours, some sizes and one product type, and generates the
  // images.
  const fillRandom = async () => {
    const name = randomLabel();
    const buyingPrice = randInt(200, 1200);
    const sellingPrice = buyingPrice + randInt(150, 800);
    setForm({
      name,
      serialNo: String(randInt(1000, 9999)),
      note: 'Generated by the dev random fill',
      vatPercentage: '0',
      discountPercentage: String(pick([0, 0, 5, 10, 15, 20])),
      buyingPrice: String(buyingPrice),
      sellingPrice: String(sellingPrice),
      description: randomSentences(1),
      longDescription: randomSentences(3),
      displayPriority: '0',
    });
    setTags(['cloth', 'dev']);

    const sized = sizes.length > 0 && Math.random() < 0.8;
    const keys = sized
      ? sizes.slice(0, Math.min(sizes.length, randInt(2, 5))).map((s) => String(s.id))
      : [NO_SIZE];
    const palette = [...colors].sort(() => Math.random() - 0.5).slice(0, randInt(1, 2));
    const colours = (palette.length ? palette : [null]).map((c) => {
      const colour = newColour(c?.id ?? '');
      keys.forEach((k) => {
        colour.stock[k] = String(randInt(0, 15));
      });
      return colour;
    });
    const types = {};
    if (productTypes.length > 0) {
      types[pick(productTypes).id] = sized ? keys : [];
    }
    const prices = {};
    if (sized && keys.length > 1) prices[keys[keys.length - 1]] = String(sellingPrice + 100);
    setVariants({ sizes: keys, prices, types, colours });

    setFeatured([await randomImageFile(name)]);
    setAdditional(
      await Promise.all(
        Array.from({ length: randInt(0, 2) }, () => randomImageFile(name)),
      ),
    );
    setErrors({});
    setVariantErrors([]);
    setFormError('');
    setDuplicated(false);
  };

  const focusFirstError = (found) => {
    const first = FIELD_ORDER.find((key) => found[key]);
    if (!first) return;
    const target = document.getElementById(
      first === 'variants' ? 'variant-errors' : `field-${first}`,
    );
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target?.focus?.({ preventScroll: true });
  };

  const colourName = (colour) =>
    colors.find((c) => String(c.id) === colour.colorId)?.name || 'the colour';

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');

    const found = validate();
    setErrors(found);
    setVariantErrors(found.variants || []);
    if (Object.keys(found).length > 0) {
      focusFirstError(found);
      return;
    }

    const body = new FormData();
    body.append('name', form.name.trim());
    body.append('serialNo', form.serialNo.trim());
    body.append('note', form.note.trim());
    body.append('vatPercentage', form.vatPercentage.trim());
    body.append('discountPercentage', form.discountPercentage.trim());
    const when = windowPayload({ discount: form.discountPercentage, ...discountWindow });
    body.append('discountStartsAt', when.startsAt ?? '');
    body.append('discountEndsAt', when.endsAt ?? '');
    body.append('buyingPrice', form.buyingPrice.trim());
    body.append('sellingPrice', form.sellingPrice.trim());
    body.append('tags', tags.join(','));
    body.append('description', form.description.trim());
    body.append('longDescription', form.longDescription.trim());
    body.append('variants', JSON.stringify(variantPayload(variants)));
    body.append('ageBadge', ageBadge);
    body.append('displayPriority', form.displayPriority.trim());
    body.append('myfile', featured[0]);

    setSubmitting(true);
    let saved;
    try {
      ({ data: saved } = await axiosSecure.post('/admin/products', body, {
        headers: { 'Content-Type': 'multipart/form-data' },
      }));
    } catch (err) {
      console.error(err);
      setFormError(getErrorMessage(err, 'Failed to add the product.'));
      setSubmitting(false);
      return;
    }

    toast.success('Product added');

    const failed = await uploadProductPhotos(
      axiosSecure,
      saved,
      variants.colours,
      additional,
      colourName,
    );
    if (failed.length) {
      toast.error(
        `The product was saved, but the photos of ${failed.join(', ')} could not be uploaded. Add them from the edit page.`,
        { duration: 9000 },
      );
    } else if (variants.colours.some((c) => c.files.length) || additional.length) {
      toast.success('Images uploaded');
    }

    resetForm();
    setSubmitting(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AdminPage title="Add product" width="narrow">
      <PageHeader
        title="Add product"
        description="Fill in the details to add a new product to the catalog."
        actions={<DevFillButton onFill={fillRandom} />}
      />

      {duplicated && (
        <Alert tone="info" title="Started from an existing product" className="mb-5">
          Details, colours and sizes were copied over with stock 0. Add a
          featured image, photos and the stock before saving.
        </Alert>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <Section title="Basic information">
          <div className="grid gap-5 md:grid-cols-2">
            <Field
              label="Product name"
              htmlFor="field-name"
              required
              error={errors.name}
            >
              <Input
                id="field-name"
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
                className="w-full"
              />
            </Field>
            <Field
              label="Serial number"
              htmlFor="field-serialNo"
              required
              error={errors.serialNo}
            >
              <Input
                id="field-serialNo"
                value={form.serialNo}
                onChange={(e) => setField('serialNo', e.target.value)}
                className="w-full"
              />
            </Field>
            <Field
              label="Note"
              htmlFor="field-note"
              optional
              hint="Internal note, not shown to customers."
              className="md:col-span-2"
            >
              <Input
                id="field-note"
                value={form.note}
                onChange={(e) => setField('note', e.target.value)}
                className="w-full"
              />
            </Field>
            <Field
              label="Tags"
              htmlFor="field-tags"
              hint="Press Enter or comma to add a tag. Tags help customers find the product."
              className="md:col-span-2"
            >
              <TagInput id="field-tags" tags={tags} onChange={setTags} />
            </Field>
          </div>
        </Section>

        <Section title="Pricing">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['buyingPrice', 'Buying price', '৳'],
              ['sellingPrice', 'Selling price', '৳'],
              ['vatPercentage', 'VAT', '%'],
              ['discountPercentage', 'Discount', '%'],
            ].map(([key, label, unit]) => (
              <Field
                key={key}
                label={label}
                htmlFor={`field-${key}`}
                required
                error={errors[key]}
              >
                <div className="relative">
                  <Input
                    id={`field-${key}`}
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    value={form[key]}
                    onChange={(e) => setField(key, e.target.value)}
                    placeholder="0"
                    className="w-full pr-8"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">
                    {unit}
                  </span>
                </div>
              </Field>
            ))}
          </div>
          <p className="mt-3 text-xs text-gray-500">
            Sizes priced differently get their own price under &ldquo;Sizes
            &amp; prices&rdquo;. The discount and VAT apply to every size.
          </p>
          <div className="mt-5">
            <DiscountWindowFields
              idPrefix="field-discount"
              discount={form.discountPercentage}
              startsAt={discountWindow.startsAt}
              endsAt={discountWindow.endsAt}
              onChange={(key, value) => {
                setDiscountWindow((prev) => ({ ...prev, [key]: value }));
                clearError(key === 'startsAt' ? 'discount-starts' : 'discount-ends');
                setFormError('');
              }}
              errors={{ startsAt: errors['discount-starts'], endsAt: errors['discount-ends'] }}
            />
            <p className="mt-2 text-xs text-gray-500">
              Shoppers get the higher of this discount and its product type&apos;s
              (Promotions &rarr; Update Discount), never both.
            </p>
          </div>
        </Section>

        <Section title="Descriptions">
          <div className="space-y-5">
            <Field
              label="Short description"
              htmlFor="field-description"
              required
              hint="Shown on product cards."
              error={errors.description}
            >
              <Textarea
                id="field-description"
                rows={3}
                value={form.description}
                onChange={(e) => setField('description', e.target.value)}
              />
            </Field>
            <Field
              label="Full description"
              htmlFor="field-longDescription"
              optional
              hint="Shown on the product page."
            >
              <Textarea
                id="field-longDescription"
                rows={6}
                value={form.longDescription}
                onChange={(e) => setField('longDescription', e.target.value)}
              />
            </Field>
          </div>
        </Section>

        <Section title="Images">
          <div className="space-y-5">
            <Field
              label="Featured image"
              htmlFor="field-featured"
              required
              hint="Shown on product cards."
              error={errors.featured}
            >
              <ImageDropzone
                id="field-featured"
                files={featured}
                maxMb={MAX_IMAGE_MB}
                error={errors.featured}
                onChange={(files) => {
                  setFeatured(files);
                  clearError('featured');
                }}
                onInvalid={(message) =>
                  setErrors((prev) => ({ ...prev, featured: message }))
                }
              />
            </Field>
            <Field
              label="Additional images"
              htmlFor="field-additional"
              optional
              hint={`Up to ${MAX_ADDITIONAL_IMAGES} images, shown for colours without photos of their own.`}
            >
              <ImageDropzone
                id="field-additional"
                multiple
                files={additional}
                maxMb={MAX_IMAGE_MB}
                label="Click to add images"
                onChange={handleAdditionalChange}
                onInvalid={(message) => toast.error(message)}
              />
            </Field>
          </div>
        </Section>

        <VariantsEditor
          state={variants}
          setState={changeVariants}
          sizes={sizes}
          colors={colors}
          productTypes={productTypes}
          loadingTypes={isLoadingTypes}
          sellingPrice={form.sellingPrice}
          maxMb={MAX_IMAGE_MB}
        />

        <Section title="Shop order">
          <DisplayPriorityField
            value={form.displayPriority}
            onChange={(value) => setField('displayPriority', value)}
            error={errors.displayPriority}
          />
        </Section>

        <Section title="Photo badge">
          <AgeBadgeField value={ageBadge} onChange={setAgeBadge} />
        </Section>

        {variantErrors.length > 0 && (
          <div id="variant-errors" tabIndex={-1} className="focus:outline-none">
            <Alert tone="danger" title="Check the colours and sizes">
              <ul className="list-disc space-y-0.5 pl-5">
                {variantErrors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            </Alert>
          </div>
        )}

        <Alert tone="danger">{formError}</Alert>

        <div className="sticky bottom-0 z-10 -mx-1 flex items-center justify-end gap-2 rounded-xl border border-gray-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
          <Button
            variant="ghost"
            icon={<FiRotateCcw />}
            onClick={resetForm}
            disabled={submitting}
          >
            Clear form
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            {submitting ? 'Saving...' : 'Save product'}
          </Button>
        </div>
      </form>
    </AdminPage>
  );
}
