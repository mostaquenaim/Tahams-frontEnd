import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  FiArrowDown,
  FiArrowUp,
  FiPackage,
  FiPlus,
  FiTrash2,
  FiX,
} from 'react-icons/fi';
import {
  Badge,
  Button,
  Checkbox,
  EmptyState,
  IconButton,
  Input,
  SearchInput,
  Section,
  Select,
  cx,
} from './AdminUI';
import { ImageDropzone } from './AdminForm';
import { productTypePath } from './ProductTypePicker';
import useConfirm from './useConfirm';
import { NO_SIZE, newColour, totalStock } from '../../utils/variantForm';
import { sortSizes } from '../../utils/sizeOrder';

// The colours / sizes / prices / product types part of the admin product
// form (add and edit). State and payload: utils/variantForm.js.
//
//   <VariantsEditor state={v} setState={setV} sizes={sizes} colors={colors}
//     productTypes={types} loadingTypes={...} sellingPrice={form.sellingPrice}
//     onDeletePicture={(colour, pic) => ...} // edit only
//     maxMb={10} />

const imageUrl = (filename) =>
  `${process.env.NEXT_PUBLIC_API}/admin/getimage/${filename}`;

const genderSuffix = (series) => {
  if (!series?.isGenderVaried) return '';
  return series.isForMen ? ' (Men)' : ' (Women)';
};

const chipClass = (on, disabled) =>
  cx(
    'rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors',
    disabled
      ? 'cursor-not-allowed border-gray-100 text-gray-300'
      : on
      ? 'border-gray-900 bg-gray-900 text-white'
      : 'border-gray-200 bg-white text-gray-700 hover:border-gray-400',
  );

const MAX_COLOUR_PHOTOS = 10;

export default function VariantsEditor({
  state,
  setState,
  sizes = [],
  colors = [],
  productTypes = [],
  loadingTypes = false,
  sellingPrice = '',
  onDeletePicture,
  maxMb = 10,
}) {
  const [typeSearch, setTypeSearch] = useState('');
  const [confirm, confirmDialog] = useConfirm();

  // XS S M L XL 2XL ..., not the order the sizes were created in
  const orderedSizes = useMemo(() => sortSizes(sizes), [sizes]);
  const sizeOrder = useMemo(
    () => new Map(orderedSizes.map((s, i) => [String(s.id), i])),
    [orderedSizes],
  );
  const sizeName = (k) =>
    k === NO_SIZE
      ? 'No size'
      : sizes.find((s) => String(s.id) === k)?.name ?? `#${k}`;
  const sortKeys = (keys) =>
    [...keys].sort(
      (a, b) => (sizeOrder.get(a) ?? 1e6) - (sizeOrder.get(b) ?? 1e6),
    );

  const realSizes = state.sizes.filter((k) => k !== NO_SIZE);
  const noSize = state.sizes.includes(NO_SIZE);
  const selectedTypes = Object.keys(state.types);

  /* ---------------- sizes ---------------- */

  const addSize = (k) =>
    setState((prev) => {
      if (prev.sizes.includes(k)) return prev;
      return {
        ...prev,
        sizes: k === NO_SIZE ? [NO_SIZE] : sortKeys([...prev.sizes, k]),
        // offered in every colour (sold out until stock is entered)
        colours: prev.colours.map((c) => ({
          ...c,
          stock: { ...c.stock, [k]: c.stock[k] ?? '0' },
        })),
        // and in every product type already chosen (untick where not)
        types:
          k === NO_SIZE
            ? prev.types
            : Object.fromEntries(
                Object.entries(prev.types).map(([cat, keys]) => [
                  cat,
                  keys.includes(k) ? keys : sortKeys([...keys, k]),
                ]),
              ),
      };
    });

  const removeSize = async (k) => {
    const units = state.colours.reduce(
      (n, c) => n + (Number(c.stock[k]) || 0),
      0,
    );
    if (
      units > 0 &&
      !(await confirm({
        title: `Remove size ${sizeName(k)}?`,
        description: `Its stock (${units}) will be set to 0 in every colour when you save.`,
        confirmLabel: 'Remove size',
      }))
    ) {
      return;
    }
    setState((prev) => {
      const { [k]: _price, ...prices } = prev.prices;
      return {
        ...prev,
        sizes: prev.sizes.filter((x) => x !== k),
        prices,
        types: Object.fromEntries(
          Object.entries(prev.types).map(([cat, keys]) => [
            cat,
            keys.filter((x) => x !== k),
          ]),
        ),
        colours: prev.colours.map((c) => {
          const { [k]: _s, ...stock } = c.stock;
          return { ...c, stock };
        }),
      };
    });
  };

  const setPrice = (k, value) =>
    setState((prev) => ({ ...prev, prices: { ...prev.prices, [k]: value } }));

  /* ---------------- product types ---------------- */

  const filteredTypes = useMemo(() => {
    const term = typeSearch.trim().toLowerCase();
    if (!term) return productTypes;
    return productTypes.filter((t) =>
      `${t.name} ${productTypePath(t)}`.toLowerCase().includes(term),
    );
  }, [productTypes, typeSearch]);

  const toggleType = (id, on) =>
    setState((prev) => {
      const types = { ...prev.types };
      if (on) types[id] = prev.sizes.filter((k) => k !== NO_SIZE);
      else delete types[id];
      return { ...prev, types };
    });

  const toggleTypeSize = (id, k) =>
    setState((prev) => {
      const keys = prev.types[id] || [];
      return {
        ...prev,
        types: {
          ...prev.types,
          [id]: keys.includes(k)
            ? keys.filter((x) => x !== k)
            : sortKeys([...keys, k]),
        },
      };
    });

  /* ---------------- colours ---------------- */

  const updateColour = (key, patch) =>
    setState((prev) => ({
      ...prev,
      colours: prev.colours.map((c) =>
        c.key === key ? { ...c, ...(typeof patch === 'function' ? patch(c) : patch) } : c,
      ),
    }));

  const addColour = () =>
    setState((prev) => {
      const colour = newColour();
      for (const k of prev.sizes) colour.stock[k] = '0';
      return { ...prev, colours: [...prev.colours, colour] };
    });

  const removeColour = async (colour) => {
    const units = unitsOf(colour, state.sizes);
    const name =
      colors.find((c) => String(c.id) === colour.colorId)?.name || 'this colour';
    if (
      colour.id &&
      !(await confirm({
        title: `Remove ${name}?`,
        description: `${units ? `Its stock (${units}) will be set to 0 when you save. ` : ''}Orders that have it keep it.`,
        confirmLabel: 'Remove colour',
      }))
    ) {
      return;
    }
    setState((prev) => ({
      ...prev,
      colours: prev.colours.filter((c) => c.key !== colour.key),
    }));
  };

  const moveColour = (index, delta) =>
    setState((prev) => {
      const colours = [...prev.colours];
      const to = index + delta;
      if (to < 0 || to >= colours.length) return prev;
      [colours[index], colours[to]] = [colours[to], colours[index]];
      return { ...prev, colours };
    });

  const usedColorIds = new Set(state.colours.map((c) => c.colorId));
  const total = totalStock(state);

  return (
    <>
      {confirmDialog}
      <Section
        title="Sizes & prices"
        actions={
          <Badge tone={state.sizes.length ? 'info' : 'neutral'}>
            {state.sizes.length} chosen
          </Badge>
        }
      >
        <div id="field-sizes" tabIndex={-1} className="space-y-4 focus:outline-none">
          <p className="text-sm text-gray-500">
            The sizes this product comes in. A size can have its own price
            (same for every colour); leave it empty for the selling price.
          </p>
          <div className="flex flex-wrap gap-2">
            {orderedSizes.map((s) => {
              const k = String(s.id);
              const on = state.sizes.includes(k);
              return (
                <button
                  key={k}
                  type="button"
                  disabled={noSize}
                  aria-pressed={on}
                  className={chipClass(on, noSize)}
                  onClick={() => (on ? removeSize(k) : addSize(k))}
                >
                  {s.name}
                </button>
              );
            })}
            <button
              type="button"
              disabled={realSizes.length > 0}
              aria-pressed={noSize}
              title={
                realSizes.length
                  ? 'Remove the sizes first'
                  : 'For products without sizes (bags, caps...)'
              }
              className={chipClass(noSize, realSizes.length > 0)}
              onClick={() => (noSize ? removeSize(NO_SIZE) : addSize(NO_SIZE))}
            >
              No size
            </button>
          </div>

          {state.sizes.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-gray-200">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs font-medium uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Size</th>
                    <th className="px-3 py-2">Own price</th>
                    <th className="w-10 px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {state.sizes.map((k) => (
                    <tr key={k}>
                      <td className="px-3 py-2 font-medium text-gray-900">
                        {sizeName(k)}
                      </td>
                      <td className="px-3 py-2">
                        <div className="relative w-40">
                          <Input
                            size="sm"
                            type="number"
                            min={1}
                            step={1}
                            inputMode="numeric"
                            aria-label={`Price of size ${sizeName(k)}`}
                            value={state.prices[k] ?? ''}
                            onChange={(e) => setPrice(k, e.target.value)}
                            placeholder={sellingPrice ? String(sellingPrice) : 'Selling price'}
                            className="w-full pr-7"
                          />
                          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                            ৳
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <IconButton
                          size="sm"
                          label={`Remove size ${sizeName(k)}`}
                          icon={<FiX />}
                          onClick={() => removeSize(k)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Section>

      <Section
        title="Product types"
        actions={
          <Badge tone={selectedTypes.length ? 'info' : 'neutral'}>
            {selectedTypes.length} selected
          </Badge>
        }
        bodyClassName="p-0"
      >
        <div className="border-b border-gray-200 p-4">
          <p className="mb-3 text-sm text-gray-500">
            Where the product is listed, and which sizes each type sells
            (e.g. Adults S–3XL, Bigboss 4XL+). Stock is shared: a size sold
            in one type is gone in the others. A type with no size ticked
            only shows the product in that category.
          </p>
          <SearchInput
            value={typeSearch}
            onValueChange={setTypeSearch}
            placeholder="Search product types..."
          />
        </div>
        <div id="field-types" tabIndex={-1} className="p-4 focus:outline-none">
          {loadingTypes ? (
            <div className="grid gap-3 md:grid-cols-2" aria-busy="true">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-lg bg-gray-100" />
              ))}
            </div>
          ) : filteredTypes.length === 0 ? (
            <EmptyState
              icon={<FiPackage />}
              title="No product types found"
              description={typeSearch ? 'Try a different search.' : 'Add a product type first.'}
            />
          ) : (
            <div className="grid items-start gap-3 md:grid-cols-2">
              {filteredTypes.map((t) => {
                const keys = state.types[t.id];
                const on = Boolean(keys);
                return (
                  <div
                    key={t.id}
                    className={cx(
                      'rounded-lg border p-3 transition-colors',
                      on ? 'border-gray-900/30 bg-gray-50' : 'border-gray-200 hover:border-gray-300',
                    )}
                  >
                    <label className="flex cursor-pointer items-start gap-3">
                      <Checkbox
                        className="mt-0.5"
                        checked={on}
                        onChange={(e) => toggleType(t.id, e.target.checked)}
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-gray-900">
                          {t.name}
                        </span>
                        <span className="block text-xs text-gray-500">
                          {productTypePath(t)}
                          {genderSuffix(t.category?.category)}
                        </span>
                      </span>
                    </label>
                    {on && realSizes.length > 0 && (
                      <div className="mt-3 border-t border-gray-200 pt-3">
                        <p className="mb-2 text-xs text-gray-500">
                          Sizes sold here
                          {keys.length === 0 && ' (none: only listed here)'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {realSizes.map((k) => (
                            <button
                              key={k}
                              type="button"
                              aria-pressed={keys.includes(k)}
                              className={cx(chipClass(keys.includes(k), false), 'px-2 py-1 text-xs')}
                              onClick={() => toggleTypeSize(t.id, k)}
                            >
                              {sizeName(k)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Section>

      <Section
        title="Colours & stock"
        actions={
          <>
            <Badge tone="neutral">{total} units</Badge>
            <Button size="sm" icon={<FiPlus />} onClick={addColour}>
              Add colour
            </Button>
          </>
        }
      >
        <div id="field-colours" tabIndex={-1} className="space-y-4 focus:outline-none">
          <p className="text-sm text-gray-500">
            Each colour&apos;s stock per size. Leave a box empty if the colour
            doesn&apos;t come in that size; 0 means sold out. Photos are
            optional: a colour without its own shows the product&apos;s photos.
          </p>
          {state.sizes.length === 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Choose the sizes first.
            </p>
          )}
          {state.colours.map((colour, index) => {
            const chosen = colors.find((c) => String(c.id) === colour.colorId);
            const photoCount = colour.pictures.length + colour.files.length;
            return (
              <div key={colour.key} className="rounded-lg border border-gray-200 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="h-9 w-9 shrink-0 rounded-lg border border-gray-200"
                    style={{ backgroundColor: chosen?.colorCode || 'transparent' }}
                    aria-hidden="true"
                  />
                  <Select
                    aria-label={`Colour ${index + 1}`}
                    value={colour.colorId}
                    onValueChange={(v) => updateColour(colour.key, { colorId: v })}
                    width="w-full sm:w-56"
                  >
                    <option value="">
                      {state.colours.length > 1 ? 'Pick a colour' : 'No colour'}
                    </option>
                    {colors.map((c) => (
                      <option
                        key={c.id}
                        value={String(c.id)}
                        disabled={String(c.id) !== colour.colorId && usedColorIds.has(String(c.id))}
                      >
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  <span className="ml-auto flex items-center gap-1">
                    <IconButton
                      size="sm"
                      label="Move up"
                      icon={<FiArrowUp />}
                      disabled={index === 0}
                      onClick={() => moveColour(index, -1)}
                    />
                    <IconButton
                      size="sm"
                      label="Move down"
                      icon={<FiArrowDown />}
                      disabled={index === state.colours.length - 1}
                      onClick={() => moveColour(index, 1)}
                    />
                    <IconButton
                      size="sm"
                      label="Remove colour"
                      icon={<FiTrash2 />}
                      disabled={state.colours.length === 1}
                      onClick={() => removeColour(colour)}
                    />
                  </span>
                </div>
                {index === 0 && state.colours.length > 1 && (
                  <p className="mt-1 text-xs text-gray-500">
                    The first colour is shown first on the product page.
                  </p>
                )}

                {state.sizes.length > 0 && (
                  <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
                    {state.sizes.map((k) => {
                      const value = colour.stock[k] ?? '';
                      const before = colour.before[k];
                      return (
                        <label key={k} className="block">
                          <span className="mb-1 block text-xs font-medium text-gray-600">
                            {k === NO_SIZE ? 'Stock' : sizeName(k)}
                          </span>
                          <Input
                            size="sm"
                            type="number"
                            min={0}
                            step={1}
                            inputMode="numeric"
                            value={value}
                            placeholder="—"
                            onChange={(e) =>
                              updateColour(colour.key, (c) => ({
                                stock: { ...c.stock, [k]: e.target.value },
                              }))
                            }
                            className={cx('w-full', value === '' && 'bg-gray-50')}
                          />
                          {before !== undefined && value !== '' && Number(value) !== before && (
                            <span className="mt-0.5 block text-[11px] text-gray-500">
                              was {before}
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                )}

                <div className="mt-4">
                  <p className="mb-2 text-xs font-medium text-gray-600">
                    Photos of this colour{' '}
                    <span className="font-normal text-gray-400">(optional)</span>
                  </p>
                  {colour.pictures.length > 0 && (
                    <ul className="mb-3 grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                      {colour.pictures.map((pic) => (
                        <li
                          key={pic.id}
                          className="group relative aspect-square overflow-hidden rounded-lg border border-gray-200 bg-gray-50"
                        >
                          <img
                            src={imageUrl(pic.thumb || pic.filename)}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                          {onDeletePicture && (
                            <button
                              type="button"
                              onClick={() => onDeletePicture(colour, pic)}
                              aria-label="Delete photo"
                              className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-gray-900/70 text-white opacity-0 transition-opacity hover:bg-gray-900 focus:opacity-100 group-hover:opacity-100"
                            >
                              <FiX className="h-3 w-3" />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  <ImageDropzone
                    id={`colour-photos-${colour.key}`}
                    multiple
                    files={colour.files}
                    maxMb={maxMb}
                    label="Add photos"
                    onChange={(files) => {
                      if (colour.pictures.length + files.length > MAX_COLOUR_PHOTOS) {
                        toast.error(`Up to ${MAX_COLOUR_PHOTOS} photos per colour.`);
                        return;
                      }
                      updateColour(colour.key, { files });
                    }}
                    onInvalid={(message) => toast.error(message)}
                  />
                  {photoCount === 0 && state.colours.length > 1 && (
                    <p className="mt-1 text-xs text-gray-400">
                      No photos: the product&apos;s photos are shown.
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Section>
    </>
  );
}

function unitsOf(colour, sizeKeys) {
  return sizeKeys.reduce((n, k) => n + (Number(colour.stock[k]) || 0), 0);
}
