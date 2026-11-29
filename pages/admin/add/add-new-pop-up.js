import { useRouter } from 'next/router';
import toast from 'react-hot-toast';
import { FiArrowLeft } from 'react-icons/fi';
import { AdminPage, Button, PageHeader } from '../../../components/Admin';
import PopUpForm from '../../../components/Admin/PopUpForm';
import { usePopUpsAdmin } from '../../../Hooks/usePopUps';

// New storefront pop-up. Rules and the overlap check live in the backend
// (src/Admin/pop-ups); see components/Admin/PopUpForm.
const AddNewPopUp = () => {
  const router = useRouter();
  // For the server clock offset, so "now" defaults and countdowns use the
  // server's time even if this computer's clock is wrong. If it can't load,
  // the form still works (the backend checks every time anyway).
  const { data, isPending } = usePopUpsAdmin();

  return (
    <AdminPage title="New pop-up" width="form">
      <PageHeader
        eyebrow={
          <Button href="/admin/edit/update-pop-up" variant="ghost" size="sm" icon={<FiArrowLeft />}>
            All pop-ups
          </Button>
        }
        title="New pop-up"
        description="Schedule a promotional pop-up for the home page. Only one pop-up can be on at a time."
      />
      {isPending ? (
        <div className="h-96 animate-pulse rounded-xl border border-gray-200 bg-white" aria-busy="true" />
      ) : (
        <PopUpForm
          mode="create"
          clockOffset={data?.clockOffset || 0}
          onSaved={() => {
            toast.success('Pop-up created');
            router.push('/admin/edit/update-pop-up');
          }}
        />
      )}
    </AdminPage>
  );
};

export default AddNewPopUp;
