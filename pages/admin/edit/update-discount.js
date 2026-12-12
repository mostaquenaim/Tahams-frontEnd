import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { FiEdit2, FiPercent, FiSearch, FiTrash2 } from 'react-icons/fi';
import useMultiSelect from '../../../Hooks/useMultiSelect';
import {
  useBulkDiscount,
  useClearOwnDiscounts,
  useDiscountTypes,
  useOwnDiscounts,
} from '../../../Hooks/useBulkDiscount';
import {
  AdminPage,
  Alert,
  Badge,
  Button,
  Checkbox,
  EmptyState,
  Field,
  FormActions,
  IconButton,
  Input,
  Modal,
  PageHeader,
  Section,
  Spinner,
  TBody,
  THead,
  Table,
  Td,
  Th,
  Tr,
  getErrorMessage,
} from '../../../components/Admin';
import ProductTypePicker from '../../../components/Admin/ProductTypePicker';
import BulkDiscountConfirmModal from '../../../components/Admin/BulkDiscountConfirmModal';
import DiscountWindowFields from '../../../components/Admin/DiscountWindowFields';
import { serverNow, usePriceNow } from '../../../Contexts/PriceClock';
import {
  MAX_DISCOUNT,
  MIN_DISCOUNT,
  STATUS_LABELS,
  describeWindow,
  hasErrors,
  parseDiscount,
  validateBulkDiscount,
  windowInputs,
  windowPayload,
  windowStatus,
} from '../../../utils/discount';

// Product type discounts (backend docs/DISCOUNTS.md):
//   1. set a discount, with an optional start and end, on product types
//   2. see every type discount and its status
//   3. clear products' own discounts, so only their type's counts
// A shopper always gets the HIGHER of a product's own discount and its
// type's, never both. Rules: utils/discount.js; API: Hooks/useBulkDiscount.

// The picker wants { id, name, category: { name, category: { name } } }.
const toPickerItem = (t) => ({
  ...t,
  category: { name: t.categoryName, category: { name: t.seriesName } },
});

const typePath = (t) => [t.categoryName, t.seriesName].filter(Boolean).join(' · ');

const windowOf = (row) => ({
  percent: row.discountPercentage,
  startsAt: row.discountStartsAt,
  endsAt: row.discountEndsAt,
});

function StatusBadge({ status }) {
  const s = STATUS_LABELS[status] || STATUS_LABELS.none;
  return <Badge tone={s.tone} dot={status === 'live'}>{s.label}</Badge>;
}

/* ---- 1. set a type discount --------------------------------------- */

function SetTypeDiscount({ types, loading, editRequest }) {
  const selection = useMultiSelect();
  const bulkDiscount = useBulkDiscount();
  const [discount, setDiscount] = useState('');
  const [when, setWhen] = useState({ startsAt: '', endsAt: '' });
  const [submitted, setSubmitted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // Frozen at submit: the modal and the request use this.
  const [request, setRequest] = useState({ categoryIds: [], discountPercentage: 0 });
  const priceNow = usePriceNow();

  // "Edit" on a row of the list below fills this form with that type alone.
  useEffect(() => {
    if (!editRequest) return;
    const { row } = editRequest;
    selection.clear();
    selection.toggleMany([row.id]);
    setDiscount(String(row.discountPercentage || ''));
    setWhen(windowInputs({ startsAt: row.discountStartsAt, endsAt: row.discountEndsAt }));
    setSubmitted(false);
    bulkDiscount.reset();
    // only when another row is chosen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editRequest]);

  const values = { discount, selectedIds: selection.selectedIds, ...when };
  const errors = submitted ? validateBulkDiscount({ ...values, now: priceNow }) : {};

  const handleSubmit = (event) => {
    event.preventDefault();
    setSubmitted(true);
    bulkDiscount.reset();
    if (hasErrors(validateBulkDiscount({ ...values, now: serverNow() }))) return;
    const percent = parseDiscount(discount);
    const payload = windowPayload({ discount, ...when });
    setRequest({ categoryIds: selection.selectedIds, discountPercentage: percent, ...payload });
    setConfirming(true);
  };

  const handleConfirm = () => {
    bulkDiscount.mutate(request, {
      onSuccess: (result) => {
        setConfirming(false);
        toast.success(result.message);
        setDiscount('');
        setWhen({ startsAt: '', endsAt: '' });
        selection.clear();
        setSubmitted(false);
      },
      // the error shows in the form's alert
      onError: () => setConfirming(false),
    });
  };

  const items = useMemo(() => types.map(toPickerItem), [types]);

  return (
    <Section title="Set a product type discount" icon={<FiPercent />} bodyClassName="p-0">
      <form onSubmit={handleSubmit} noValidate>
        <div className="space-y-5 p-5">
          <Field
            label="Discount percentage"
            htmlFor="discount"
            required
            hint={`A whole number from ${MIN_DISCOUNT} to ${MAX_DISCOUNT}. Replaces the selected types' discount; 0 removes it. Products' own discounts are not changed.`}
            error={errors.discount}
          >
            <div className="relative w-40">
              <Input
                id="discount"
                type="number"
                inputMode="numeric"
                min={MIN_DISCOUNT}
                max={MAX_DISCOUNT}
                step={1}
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                placeholder="0"
                className="w-full pr-8"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">
                %
              </span>
            </div>
          </Field>

          <DiscountWindowFields
            idPrefix="type-discount"
            discount={discount}
            startsAt={when.startsAt}
            endsAt={when.endsAt}
            onChange={(key, value) => setWhen((prev) => ({ ...prev, [key]: value }))}
            errors={errors}
          />

          <Field label="Product types" required error={errors.categories}>
            <ProductTypePicker
              items={items}
              loading={loading}
              selection={selection}
              error={errors.categories}
              renderExtra={(t) =>
                t.discountPercentage > 0 ? (
                  <span className="flex items-center gap-1.5 text-xs text-gray-500">
                    {t.discountPercentage}%
                    <StatusBadge status={windowStatus(windowOf(t), priceNow)} />
                  </span>
                ) : null
              }
            />
          </Field>

          <Alert tone="danger">
            {bulkDiscount.isError &&
              getErrorMessage(bulkDiscount.error, 'Could not save the discount.')}
          </Alert>
        </div>

        <FormActions>
          <Button type="submit" variant="primary" loading={bulkDiscount.isPending}>
            {bulkDiscount.isPending ? 'Saving...' : 'Set discount'}
          </Button>
        </FormActions>
      </form>

      <BulkDiscountConfirmModal
        open={confirming}
        discount={request.discountPercentage}
        startsAt={request.startsAt}
        endsAt={request.endsAt}
        categoryIds={request.categoryIds}
        applying={bulkDiscount.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={handleConfirm}
      />
    </Section>
  );
}

/* ---- 2. every type discount ---------------------------------------- */

function TypeDiscountList({ types, loading, error, onEdit }) {
  const priceNow = usePriceNow();
  const rows = types.filter((t) => t.discountPercentage > 0);
  return (
    <Section title="Product type discounts" bodyClassName="p-0">
      {loading ? (
        <p className="flex items-center gap-2 p-5 text-sm text-gray-500">
          <Spinner /> Loading...
        </p>
      ) : error ? (
        <div className="p-5">
          <Alert tone="danger">{getErrorMessage(error, 'Could not load the product types.')}</Alert>
        </div>
      ) : rows.length === 0 ? (
        <EmptyState icon={<FiPercent />} title="No product type has a discount" />
      ) : (
        <Table>
          <THead>
            <Th>Product type</Th>
            <Th align="right">Discount</Th>
            <Th>When (Bangladesh time)</Th>
            <Th>Status</Th>
            <Th align="right">Products</Th>
            <Th align="right">Edit</Th>
          </THead>
          <TBody>
            {rows.map((t) => (
              <Tr key={t.id}>
                <Td>
                  <span className="font-medium text-gray-900">{t.name}</span>
                  <span className="block text-xs text-gray-500">{typePath(t)}</span>
                </Td>
                <Td align="right" nowrap className="tabular-nums">{t.discountPercentage}%</Td>
                <Td className="text-xs text-gray-600">
                  {describeWindow({ startsAt: t.discountStartsAt, endsAt: t.discountEndsAt })}
                </Td>
                <Td nowrap><StatusBadge status={windowStatus(windowOf(t), priceNow)} /></Td>
                <Td align="right" nowrap className="tabular-nums">{t.productCount}</Td>
                <Td align="right" nowrap>
                  <IconButton label={`Edit ${t.name}'s discount`} icon={<FiEdit2 />} onClick={() => onEdit(t)} />
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
    </Section>
  );
}

/* ---- 3. clear products' own discounts ------------------------------ */

function ClearOwnDiscounts({ types, loading }) {
  const selection = useMultiSelect();
  const [searchedIds, setSearchedIds] = useState(null); // the types last searched
  const own = useOwnDiscounts(searchedIds || [], { enabled: !!searchedIds?.length });
  const clear = useClearOwnDiscounts();
  const [unticked, setUnticked] = useState(() => new Set());
  const [confirming, setConfirming] = useState(false);
  const priceNow = usePriceNow();
  const items = useMemo(() => types.map(toPickerItem), [types]);

  const products = own.data || [];
  const chosen = products.filter((p) => !unticked.has(p.id));

  const find = () => {
    setUnticked(new Set());
    clear.reset();
    setSearchedIds([...selection.selectedIds]);
  };

  const toggle = (id) =>
    setUnticked((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const doClear = () =>
    clear.mutate(
      { categoryIds: searchedIds, productIds: chosen.map((p) => p.id) },
      {
        onSuccess: (result) => {
          setConfirming(false);
          setUnticked(new Set());
          toast.success(result.message);
        },
        onError: () => setConfirming(false),
      },
    );

  return (
    <Section title="Clear products' own discounts" icon={<FiTrash2 />} bodyClassName="p-0">
      <div className="space-y-4 p-5">
        <p className="text-sm text-gray-600">
          A product with its own discount gets the higher of that and its type&apos;s. To make
          only the type discount count, find the products in some types that have their own
          discount, check the list, and clear them.
        </p>
        <ProductTypePicker items={items} loading={loading} selection={selection} />
        <Button icon={<FiSearch />} onClick={find} disabled={selection.count === 0}>
          Find products with their own discount
        </Button>
      </div>

      {searchedIds && (
        <div className="border-t border-gray-200">
          {own.isPending || own.isFetching ? (
            <p className="flex items-center gap-2 p-5 text-sm text-gray-500">
              <Spinner /> Finding products...
            </p>
          ) : own.isError ? (
            <div className="p-5">
              <Alert tone="danger">{getErrorMessage(own.error, 'Could not load the products.')}</Alert>
            </div>
          ) : products.length === 0 ? (
            <EmptyState
              icon={<FiPercent />}
              title="No product in these types has a discount of its own"
              description="Nothing to clear."
            />
          ) : (
            <>
              <Table>
                <THead>
                  <Th className="w-10">
                    <Checkbox
                      aria-label="Select all"
                      checked={unticked.size === 0}
                      onChange={() =>
                        setUnticked(unticked.size === 0 ? new Set(products.map((p) => p.id)) : new Set())
                      }
                    />
                  </Th>
                  <Th>Product</Th>
                  <Th align="right">Own discount</Th>
                  <Th>When (Bangladesh time)</Th>
                  <Th>Status</Th>
                </THead>
                <TBody>
                  {products.map((p) => (
                    <Tr key={p.id}>
                      <Td>
                        <Checkbox
                          aria-label={`Clear ${p.name}`}
                          checked={!unticked.has(p.id)}
                          onChange={() => toggle(p.id)}
                        />
                      </Td>
                      <Td>
                        <a
                          href={`/products/details/${encodeURIComponent(p.slug)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium text-gray-900 hover:underline"
                        >
                          {p.name}
                        </a>
                      </Td>
                      <Td align="right" nowrap className="tabular-nums">{p.discountPercentage}%</Td>
                      <Td className="text-xs text-gray-600">
                        {describeWindow({ startsAt: p.discountStartsAt, endsAt: p.discountEndsAt })}
                      </Td>
                      <Td nowrap><StatusBadge status={windowStatus(windowOf(p), priceNow)} /></Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
              <div className="space-y-3 p-5">
                <Alert tone="danger">
                  {clear.isError && getErrorMessage(clear.error, 'Could not clear the discounts.')}
                </Alert>
                <Button
                  variant="danger"
                  onClick={() => setConfirming(true)}
                  disabled={chosen.length === 0}
                >
                  Clear {chosen.length} own discount{chosen.length === 1 ? '' : 's'}
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      <Modal
        open={confirming}
        onClose={clear.isPending ? undefined : () => setConfirming(false)}
        icon={<FiTrash2 />}
        tone="danger"
        title={`Clear ${chosen.length} own discount${chosen.length === 1 ? '' : 's'}?`}
        footer={
          <>
            <Button onClick={() => setConfirming(false)} disabled={clear.isPending}>
              Cancel
            </Button>
            <Button variant="danger" loading={clear.isPending} onClick={doClear}>
              Clear
            </Button>
          </>
        }
      >
        <p className="text-sm text-gray-700">
          These products&apos; own discounts are set to none (with their dates). They then get only
          their product type&apos;s discount, if it has one. It can&apos;t be undone here: to give
          one back, edit the product.
        </p>
      </Modal>
    </Section>
  );
}

const UpdateDiscount = () => {
  const typesQuery = useDiscountTypes();
  const types = typesQuery.data || [];
  const [editRequest, setEditRequest] = useState(null);

  return (
    <AdminPage title="Update discount" width="form">
      <PageHeader
        title="Update discount"
        description="Discounts by product type, with optional start and end times (Bangladesh time). A shopper gets the higher of a product's own discount and its type's, never both."
      />
      <div className="space-y-6">
        <SetTypeDiscount
          types={types}
          loading={typesQuery.isPending}
          editRequest={editRequest}
        />
        <TypeDiscountList
          types={types}
          loading={typesQuery.isPending}
          error={typesQuery.error}
          onEdit={(row) => {
            setEditRequest({ row, at: Date.now() });
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
        <ClearOwnDiscounts types={types} loading={typesQuery.isPending} />
      </div>
    </AdminPage>
  );
};

export default UpdateDiscount;
