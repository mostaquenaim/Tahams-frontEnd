import { FiAlertTriangle } from 'react-icons/fi';
import { useDiscountPreview } from '../../Hooks/useBulkDiscount';
import { describeWindow } from '../../utils/discount';
import { Button, Modal, Spinner } from './AdminUI';
import { Alert, getErrorMessage } from './AdminForm';

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// "Are you sure?" for a product type discount. Shows how many products it
// reaches (asked from the backend when opened) and won't confirm when the
// answer is "none". It doesn't touch the products' own discounts: each
// product gets the higher of the two (docs/DISCOUNTS.md in the backend).
export default function BulkDiscountConfirmModal({
  open,
  discount,
  startsAt = null,
  endsAt = null,
  categoryIds,
  applying = false,
  onCancel,
  onConfirm,
}) {
  const preview = useDiscountPreview(categoryIds, { enabled: open });
  const productCount = preview.data?.productCount;
  const ownCount = preview.data?.productsWithOwnDiscount || 0;
  // On reopen the cached count shows while a fresh one loads; only a fresh
  // count may be confirmed.
  const counting = preview.isPending || preview.isFetching;
  const ready = !counting && preview.isSuccess && productCount > 0;
  const types = plural(preview.data?.productTypeCount ?? categoryIds.length, 'product type');

  let body;
  if (counting) {
    body = (
      <p className="flex items-center gap-2 text-sm text-gray-500">
        <Spinner /> Counting the products this reaches...
      </p>
    );
  } else if (preview.isError) {
    body = (
      <Alert tone="danger">
        {getErrorMessage(preview.error, 'Could not count the affected products.')}
      </Alert>
    );
  } else if (productCount === 0) {
    body = (
      <Alert tone="warning">
        These product types have no products, so nothing would change. Pick
        other types.
      </Alert>
    );
  } else if (discount === 0) {
    body = (
      <p className="text-sm text-gray-700">
        Removes the discount of {types} ({plural(productCount, 'product')}).
        Products with a discount of their own keep it.
      </p>
    );
  } else {
    body = (
      <div className="space-y-2 text-sm text-gray-700">
        <p>
          {types} ({plural(productCount, 'product')}) get <strong>{discount}% off</strong>,
          replacing these types&apos; current discount.
        </p>
        <p className="text-gray-500">When: {describeWindow({ startsAt, endsAt })} (Bangladesh time).</p>
        {ownCount > 0 && (
          <p className="text-gray-500">
            {plural(ownCount, 'product')} also {ownCount === 1 ? 'has' : 'have'} a discount of
            {ownCount === 1 ? ' its' : ' their'} own: shoppers get the higher of the two, never
            both. To use only the type discount, clear them below.
          </p>
        )}
      </div>
    );
  }

  return (
    <Modal
      open={open}
      onClose={applying ? undefined : onCancel}
      icon={<FiAlertTriangle />}
      tone="warning"
      title={discount === 0 ? 'Remove the discount?' : `Set ${discount}% discount?`}
      footer={
        <>
          <Button onClick={onCancel} disabled={applying}>
            Cancel
          </Button>
          <Button variant="primary" onClick={onConfirm} disabled={!ready} loading={applying}>
            {applying ? 'Saving...' : discount === 0 ? 'Remove discount' : 'Set discount'}
          </Button>
        </>
      }
    >
      {body}
    </Modal>
  );
}
