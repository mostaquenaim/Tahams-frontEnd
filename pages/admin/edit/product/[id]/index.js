import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { useRouter } from 'next/router';
import toast from 'react-hot-toast';
import { FiArrowLeft, FiX } from 'react-icons/fi';
import imageCompression from 'browser-image-compression';
import useAxiosSecure from '../../../../../Hooks/useAxiosSecure';
import useLoadColors from '../../../../../Hooks/useLoadColors';
import useLoadSubSubCategories from '../../../../../Hooks/useLoadSubSubCategories';
import useLoadSizes from '../../../../../Hooks/useLoadSizes';
import {
  AdminPage,
  Alert,
  Button,
  Checkbox,
  Field,
  ImageDropzone,
  Input,
  PageHeader,
  Section,
  Textarea,
  getErrorMessage,
} from '../../../../../components/Admin';
import VariantsEditor from '../../../../../components/Admin/VariantsEditor';
import TagInput, { splitTags } from '../../../../../components/Admin/TagInput';
import AgeBadgeField from '../../../../../components/Admin/AgeBadgeField';
import DisplayPriorityField, {
  displayPriorityError,
} from '../../../../../components/Admin/DisplayPriorityField';
import { useAgeBadgeSuggestion } from '../../../../../utils/storeLabels';
import useConfirm from '../../../../../components/Admin/useConfirm';
import {
  validateVariants,
  variantPayload,
  variantStateFromProduct,
} from '../../../../../utils/variantForm';
import { uploadProductPhotos } from '../../../../../utils/productPhotos';
import DiscountWindowFields from '../../../../../components/Admin/DiscountWindowFields';
import {
  windowErrors,
  windowInputs,
  windowPayload,
  windowStatus,
} from '../../../../../utils/discount';
import { bestDiscount } from '../../../../../utils/discounts';
import { serverNow, usePriceNow } from '../../../../../Contexts/PriceClock';

// Used by other admin pages (add-new-arrivals).
export const compressImage = async (item) => {
  const options = {
    maxSizeMB: 0.6,
    useWebWorker: true,
    fileType: 'image/webp',
    initialQuality: 0.9,
  };

  try {
    const compressedFile = await imageCompression(item, options);
    const newFileName = item.name || `image_${Date.now()}.jpg`;

    const renamedFile = new File([compressedFile], newFileName, {
      type: compressedFile.type,
      lastModified: Date.now(),
    });

    return renamedFile;
  } catch (error) {
    console.error('Compression failed for:', item.name, error);
    return item;
  }
};

const MAX_IMAGE_MB = 10;
const MAX_ADDITIONAL_IMAGES = 10;
const WHOLE_NUMBER = /^\d+$/;

const TEXT_FIELDS = [
  'name',
  'serialNo',
  'note',
  'vatPercentage',
  'discountPercentage',
  'buyingPrice',
  'sellingPrice',
  'description',
  'longDescription',
  'displayPriority',
];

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
  'variants',
  'displayPriority',
];

// The saved discount window of a product record.
const storedWindow = (p) => ({ startsAt: p?.discountStartsAt ?? null, endsAt: p?.discountEndsAt ?? null });

const formFromProduct = (product) =>
  Object.fromEntries(
    TEXT_FIELDS.map((key) => [
      key,
      product?.[key] === null || product?.[key] === undefined ? '' : String(product[key]),
    ]),
  );

// What shoppers get right now: the higher of the product's own discount and
// its product types' (never both), as saved.
function BestDiscountNote({ product, now }) {
  const best = bestDiscount(product, now);
  const typeName = (id) =>
    product.pscs?.find((p) => p.category?.id === id)?.category?.name || 'its product type';
  return (
    <p className="mt-2 text-xs text-gray-500">
      {best.percent > 0
        ? best.source === 'type'
          ? `Shoppers get ${best.percent}% off now, from ${typeName(best.typeId)}'s discount (higher than this product's own).`
          : `Shoppers get ${best.percent}% off now, this product's own discount.`
        : 'No discount is live for this product now.'}{' '}
      They always get the higher of the product&apos;s own and its type&apos;s discount, never both.
    </p>
  );
}

const imageUrl = (filename) =>
  `${process.env.NEXT_PUBLIC_API}/admin/getimage/${filename}`;

const EditProduct = ({ product: initialProduct }) => {
  const router = useRouter();
  const axiosSecure = useAxiosSecure();
  const colors = useLoadColors();
  const sizes = useLoadSizes();
  const [productTypes, , isLoadingTypes] = useLoadSubSubCategories();

  const [product, setProduct] = useState(initialProduct);
  const [form, setForm] = useState(() => formFromProduct(initialProduct));
  // The discount's optional start and end (datetime-local, Bangladesh time).
  const [discountWindow, setDiscountWindow] = useState(() =>
    windowInputs(storedWindow(initialProduct)),
  );
  const priceNow = usePriceNow();
  const [tags, setTags] = useState(() => splitTags(initialProduct.tags));
  const [ifStock, setIfStock] = useState(Boolean(initialProduct.ifStock));
  const [featured, setFeatured] = useState([]);
  const [extraPictures, setExtraPictures] = useState(
    initialProduct.productPictures || [],
  );
  const [additional, setAdditional] = useState([]);
  const [variants, setVariants] = useState(null);
  const [ageBadge, setAgeBadge] = useState(initialProduct.ageBadge || '');
  useAgeBadgeSuggestion(variants ? Object.keys(variants.types) : null, productTypes, setAgeBadge);
  const [errors, setErrors] = useState({});
  const [variantErrors, setVariantErrors] = useState([]);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirm, confirmDialog] = useConfirm();

  // The colours and sizes need the size list (for its order): build them
  // once it has loaded, and again after each save.
  const builtFor = useRef(null);
  useEffect(() => {
    if (sizes.length === 0 || builtFor.current === product) return;
    builtFor.current = product;
    setVariants(variantStateFromProduct(product, sizes));
  }, [sizes, product]);

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    setFormError('');
  };

  const changeVariants = (updater) => {
    setVariants(updater);
    setVariantErrors([]);
    setErrors((prev) => ({ ...prev, variants: undefined }));
    setFormError('');
  };

  const sizeName = (k) =>
    sizes.find((s) => String(s.id) === String(k))?.name ?? k;
  const colourName = (colour) =>
    colors.find((c) => String(c.id) === colour.colorId)?.name || 'the colour';

  // Photos are deleted at once (not on save), after a confirm.
  const deletePicture = async (pictureId) => {
    await axiosSecure.delete(`/admin/products/${product.id}/pictures/${pictureId}`);
  };

  const deleteColourPicture = async (colour, pic) => {
    if (
      !(await confirm({
        title: `Delete this photo of ${colourName(colour)}?`,
        description: 'It is deleted at once, not when you save.',
        confirmLabel: 'Delete photo',
      }))
    ) {
      return;
    }
    try {
      await deletePicture(pic.id);
      setVariants((prev) => ({
        ...prev,
        colours: prev.colours.map((c) =>
          c.key === colour.key
            ? { ...c, pictures: c.pictures.filter((p) => p.id !== pic.id) }
            : c,
        ),
      }));
      toast.success('Photo deleted');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not delete the photo.'));
    }
  };

  const deleteExtraPicture = async (pic) => {
    if (
      !(await confirm({
        title: 'Delete this image?',
        description: 'It is deleted at once, not when you save.',
        confirmLabel: 'Delete image',
      }))
    ) {
      return;
    }
    try {
      await deletePicture(pic.id);
      setExtraPictures((prev) => prev.filter((p) => p.id !== pic.id));
      toast.success('Image deleted');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not delete the image.'));
    }
  };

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
    const when = windowErrors({
      discount: form.discountPercentage,
      ...discountWindow,
      now: serverNow(),
      stored: storedWindow(product),
    });
    if (when.startsAt) next['discount-starts'] = when.startsAt;
    if (when.endsAt) next['discount-ends'] = when.endsAt;
    const problems = validateVariants(variants, sizeName);
    if (problems.length) next.variants = problems;
    return next;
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

  // Everything fresh from the server (ids, stock, photos) after a save, so
  // the next save compares against what is really there.
  const reload = async () => {
    const { data } = await axios.get(
      `${process.env.NEXT_PUBLIC_API}/admin/get-product-by-id/${encodeURIComponent(product.productId)}`,
    );
    setProduct(data);
    setForm(formFromProduct(data));
    setDiscountWindow(windowInputs(storedWindow(data)));
    setTags(splitTags(data.tags));
    setAgeBadge(data.ageBadge || '');
    setIfStock(Boolean(data.ifStock));
    setExtraPictures(data.productPictures || []);
    setFeatured([]);
    setAdditional([]);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!variants) return;
    setFormError('');

    const found = validate();
    setErrors(found);
    setVariantErrors(found.variants || []);
    if (Object.keys(found).length > 0) {
      focusFirstError(found);
      return;
    }

    const body = new FormData();
    TEXT_FIELDS.forEach((key) => body.append(key, form[key].trim()));
    const when = windowPayload({
      discount: form.discountPercentage,
      ...discountWindow,
      stored: storedWindow(product),
    });
    body.append('discountStartsAt', when.startsAt ?? '');
    body.append('discountEndsAt', when.endsAt ?? '');
    body.append('tags', tags.join(','));
    body.append('ifStock', String(ifStock));
    body.append('ageBadge', ageBadge);
    body.append('variants', JSON.stringify(variantPayload(variants)));
    if (featured[0]) body.append('filename', featured[0]);

    setSubmitting(true);
    let saved;
    try {
      ({ data: saved } = await axiosSecure.put(`/admin/products/${product.id}`, body, {
        headers: { 'Content-Type': 'multipart/form-data' },
      }));
    } catch (err) {
      console.error(err);
      setFormError(getErrorMessage(err, 'Failed to save the product.'));
      setSubmitting(false);
      return;
    }
    toast.success('Product saved');

    const failed = await uploadProductPhotos(
      axiosSecure,
      saved,
      variants.colours,
      additional,
      colourName,
    );
    if (failed.length) {
      toast.error(
        `The product was saved, but the photos of ${failed.join(', ')} could not be uploaded. Try adding them again.`,
        { duration: 9000 },
      );
    }

    try {
      await reload();
    } catch (err) {
      console.error(err);
      toast.error('Saved. Reload the page before editing again.', { duration: 9000 });
    }
    setSubmitting(false);
  };

  const currentFeatured = product.filename ? imageUrl(product.filename) : null;

  return (
    <AdminPage title={`Edit ${product.name}`} width="narrow">
      {confirmDialog}
      <PageHeader
        eyebrow={`Product #${product.id}`}
        title="Edit product"
        description={product.name}
        actions={
          <Button icon={<FiArrowLeft />} onClick={() => router.back()}>
            Back
          </Button>
        }
      />

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <Section title="Basic information">
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Product name" htmlFor="field-name" required error={errors.name}>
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
              hint="Press Enter or comma to add a tag."
              className="md:col-span-2"
            >
              <TagInput id="field-tags" tags={tags} onChange={setTags} />
            </Field>
            <label className="flex cursor-pointer items-start gap-3 md:col-span-2">
              <Checkbox
                className="mt-0.5"
                checked={ifStock}
                onChange={(e) => setIfStock(e.target.checked)}
              />
              <span className="text-sm">
                <span className="block font-medium text-gray-900">In stock</span>
                <span className="block text-xs text-gray-500">
                  Turned off automatically when the stock runs out, and back
                  on when stock is added to a sold-out product.
                </span>
              </span>
            </label>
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
                setErrors((prev) => ({
                  ...prev,
                  [key === 'startsAt' ? 'discount-starts' : 'discount-ends']: undefined,
                }));
                setFormError('');
              }}
              errors={{ startsAt: errors['discount-starts'], endsAt: errors['discount-ends'] }}
              status={windowStatus(
                { percent: product.discountPercentage, ...storedWindow(product) },
                priceNow,
              )}
            />
            <BestDiscountNote product={product} now={priceNow} />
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
              optional
              hint="Pick a new image only to replace the current one."
            >
              {currentFeatured && featured.length === 0 && (
                <img
                  src={currentFeatured}
                  alt="Current featured"
                  className="mb-3 max-h-48 rounded-lg border border-gray-200 object-contain"
                />
              )}
              <ImageDropzone
                id="field-featured"
                files={featured}
                maxMb={MAX_IMAGE_MB}
                label="Replace the featured image"
                onChange={setFeatured}
                onInvalid={(message) => toast.error(message)}
              />
            </Field>
            <Field
              label="Additional images"
              htmlFor="field-additional"
              optional
              hint="Shown for colours without photos of their own. Deleting an image takes effect at once."
            >
              {extraPictures.length > 0 && (
                <ul className="mb-3 grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                  {extraPictures.map((pic) => (
                    <li
                      key={pic.id}
                      className="group relative aspect-square overflow-hidden rounded-lg border border-gray-200 bg-gray-50"
                    >
                      <img
                        src={imageUrl(pic.thumb || pic.filename)}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => deleteExtraPicture(pic)}
                        aria-label="Delete image"
                        className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-gray-900/70 text-white opacity-0 transition-opacity hover:bg-gray-900 focus:opacity-100 group-hover:opacity-100"
                      >
                        <FiX className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <ImageDropzone
                id="field-additional"
                multiple
                files={additional}
                maxMb={MAX_IMAGE_MB}
                label="Add images"
                onChange={(files) => {
                  if (files.length > MAX_ADDITIONAL_IMAGES) {
                    toast.error(`Up to ${MAX_ADDITIONAL_IMAGES} images at a time.`);
                    return;
                  }
                  setAdditional(files);
                }}
                onInvalid={(message) => toast.error(message)}
              />
            </Field>
          </div>
        </Section>

        {variants ? (
          <VariantsEditor
            state={variants}
            setState={changeVariants}
            sizes={sizes}
            colors={colors}
            productTypes={productTypes}
            loadingTypes={isLoadingTypes}
            sellingPrice={form.sellingPrice}
            onDeletePicture={deleteColourPicture}
            maxMb={MAX_IMAGE_MB}
          />
        ) : (
          <Section title="Colours, sizes & stock">
            <p className="text-sm text-gray-500">Loading...</p>
          </Section>
        )}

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
            disabled={submitting}
            onClick={async () => {
              if (
                await confirm({
                  title: 'Discard your changes?',
                  description: 'The form goes back to what is saved.',
                  confirmLabel: 'Discard',
                })
              ) {
                window.location.reload();
              }
            }}
          >
            Discard changes
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            disabled={!variants}
          >
            {submitting ? 'Saving...' : 'Save changes'}
          </Button>
        </div>
      </form>
    </AdminPage>
  );
};

export const getServerSideProps = async (context) => {
  const { id } = context.params;

  try {
    const response = await axios.get(
      `${process.env.NEXT_PUBLIC_API}/admin/get-product-by-id/${encodeURIComponent(id)}`,
    );
    const product = response.data;
    if (!product) return { notFound: true };

    return {
      props: { product },
    };
  } catch (error) {
    console.error('Error fetching product:', error);
    return {
      notFound: true,
    };
  }
};

export default EditProduct;
