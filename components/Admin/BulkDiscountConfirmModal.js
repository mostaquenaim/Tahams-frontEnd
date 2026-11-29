import { FiAlertTriangle } from 'react-icons/fi';
import { useDiscountPreview } from '../../Hooks/useBulkDiscount';
import { Button, Modal, Spinner } from './AdminUI';
import { Alert, getErrorMessage } from './AdminForm';

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// "Are you sure?" for a bulk discount. It's an overwrite with no undo, so it
// shows how many products will change (asked from the backend when opened)
// and won't confirm when the answer is "none".
export default function BulkDiscountConfirmModal({
  open,
  discount,
  categoryIds,
  applying = false,
  onCancel,
  onConfirm,
}) {
  const preview = useDiscountPreview(categoryIds, { enabled: open });
  const productCount = preview.data?.productCount;
  // On reopen the cached count shows while a fresh one loads; only a fresh
  // count may be confirmed.
  const counting = preview.isPending || preview.isFetching;
  const ready = !counting && preview.isSuccess && productCount > 0;

  let body;
  if (counting) {
    body = (
      <p className="flex items-center gap-2 text-sm text-gray-500">
        <Spinner /> Counting the products this changes...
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
  } else {
    body = (
      <p className="text-sm text-gray-700">
        Every one of these{' '}
        <strong>{plural(productCount, 'product')}</strong> in{' '}
        {plural(preview.data.productTypeCount, 'product type')} gets{' '}
        <strong>{discount}% off</strong>, replacing its current discount.
        {discount === 0 && ' This removes their discounts.'} It can&apos;t be
        undone.
      </p>
    );
  }

  return (
    <Modal
      open={open}
      onClose={applying ? undefined : onCancel}
      icon={<FiAlertTriangle />}
      tone="warning"
      title={`Apply ${discount}% discount?`}
      footer={
        <>
          <Button onClick={onCancel} disabled={applying}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={onConfirm}
            disabled={!ready}
            loading={applying}
          >
            {applying
              ? 'Applying...'
              : ready
                ? `Apply to ${plural(productCount, 'product')}`
                : 'Apply discount'}
          </Button>
        </>
      }
    >
      {body}
    </Modal>
  );
}
