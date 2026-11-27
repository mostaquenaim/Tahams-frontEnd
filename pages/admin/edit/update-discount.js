import { useState } from 'react';
import toast from 'react-hot-toast';
import useLoadSubSubCategories from '../../../Hooks/useLoadSubSubCategories';
import useMultiSelect from '../../../Hooks/useMultiSelect';
import { useBulkDiscount } from '../../../Hooks/useBulkDiscount';
import {
  AdminPage,
  Alert,
  Button,
  Field,
  FormActions,
  Input,
  PageHeader,
  getErrorMessage,
} from '../../../components/Admin';
import ProductTypePicker from '../../../components/Admin/ProductTypePicker';
import BulkDiscountConfirmModal from '../../../components/Admin/BulkDiscountConfirmModal';
import {
  MAX_DISCOUNT,
  MIN_DISCOUNT,
  hasErrors,
  parseDiscount,
  validateBulkDiscount,
} from '../../../utils/discount';

// Set one discount on every product in the chosen product types. Rules live
// in utils/discount, the API in Hooks/useBulkDiscount, the list in
// ProductTypePicker; this page only wires them together.
const UpdateDiscount = () => {
  const [productTypes, , isPending] = useLoadSubSubCategories();
  const selection = useMultiSelect();
  const bulkDiscount = useBulkDiscount();

  const [discount, setDiscount] = useState('');
  // Errors show after the first submit and then follow the inputs live.
  const [submitted, setSubmitted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // What the admin is confirming, frozen at submit: the modal and the request
  // use this, so resetting the form can't change them (e.g. during the
  // modal's closing animation).
  const [request, setRequest] = useState({
    categoryIds: [],
    discountPercentage: 0,
  });

  const errors = submitted
    ? validateBulkDiscount({ discount, selectedIds: selection.selectedIds })
    : {};

  const handleSubmit = (event) => {
    event.preventDefault();
    setSubmitted(true);
    bulkDiscount.reset();
    const next = validateBulkDiscount({
      discount,
      selectedIds: selection.selectedIds,
    });
    if (hasErrors(next)) return;
    setRequest({
      categoryIds: selection.selectedIds,
      discountPercentage: parseDiscount(discount),
    });
    setConfirming(true);
  };

  const handleConfirm = () => {
    bulkDiscount.mutate(request, {
      onSuccess: (result) => {
        setConfirming(false);
        if (result.updatedCount > 0) {
          toast.success(result.message);
          setDiscount('');
          selection.clear();
          setSubmitted(false);
        } else {
          // Kept as-is so the admin can adjust the selection.
          toast(result.message, { icon: '⚠️' });
        }
      },
      // the error shows in the form's alert
      onError: () => setConfirming(false),
    });
  };

  return (
    <AdminPage title="Update discount" width="form">
      <PageHeader
        title="Update discount"
        description="Set one discount percentage on every product in the product types you select."
      />

      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-xl border border-gray-200 bg-white shadow-sm"
      >
        <div className="space-y-5 p-5">
          <Field
            label="Discount percentage"
            htmlFor="discount"
            required
            hint={`A whole number from ${MIN_DISCOUNT} to ${MAX_DISCOUNT}. Replaces the current discount on every product in the selected types; 0 removes discounts.`}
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

          <Field label="Product types" required error={errors.categories}>
            <ProductTypePicker
              items={productTypes}
              loading={isPending}
              selection={selection}
              error={errors.categories}
            />
          </Field>

          <Alert tone="danger">
            {bulkDiscount.isError &&
              getErrorMessage(bulkDiscount.error, 'Could not update the discount.')}
          </Alert>
        </div>

        <FormActions>
          <Button type="submit" variant="primary" loading={bulkDiscount.isPending}>
            {bulkDiscount.isPending ? 'Applying...' : 'Apply discount'}
          </Button>
        </FormActions>
      </form>

      <BulkDiscountConfirmModal
        open={confirming}
        discount={request.discountPercentage}
        categoryIds={request.categoryIds}
        applying={bulkDiscount.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={handleConfirm}
      />
    </AdminPage>
  );
};

export default UpdateDiscount;
