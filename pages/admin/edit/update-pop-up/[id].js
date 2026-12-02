import { useState } from 'react';
import { useRouter } from 'next/router';
import toast from 'react-hot-toast';
import { FiArrowLeft, FiSquare } from 'react-icons/fi';
import { AdminPage, Badge, Button, EmptyState, PageHeader, Section, getErrorMessage } from '../../../../components/Admin';
import PopUpForm from '../../../../components/Admin/PopUpForm';
import { usePopUpAdmin } from '../../../../Hooks/usePopUps';
import { STATUS, statusAt } from '../../../../utils/popUpRules';

// Edit one pop-up. The form starts from the version loaded here; if someone
// else saves first, the backend refuses (409 stale_version) and "Reload"
// remounts the form on the latest version.
const EditPopUp = () => {
  const router = useRouter();
  const { id } = router.query;
  const { popUp, data, isPending, isError, error, refetch } = usePopUpAdmin(id);
  const [formKey, setFormKey] = useState(0);

  const back = (
    <Button href="/admin/edit/update-pop-up" variant="ghost" size="sm" icon={<FiArrowLeft />}>
      All pop-ups
    </Button>
  );

  const reload = async () => {
    await refetch();
    setFormKey((k) => k + 1);
  };

  let body;
  if (!router.isReady || isPending) {
    body = <div className="h-96 animate-pulse rounded-xl border border-gray-200 bg-white" aria-busy="true" />;
  } else if (isError) {
    body = (
      <Section bodyClassName="p-0">
        <EmptyState
          icon={<FiSquare />}
          title="Could not load the pop-up"
          description={getErrorMessage(error, 'Please check your connection and try again.')}
          action={<Button onClick={() => refetch()}>Try again</Button>}
        />
      </Section>
    );
  } else if (!popUp) {
    body = (
      <Section bodyClassName="p-0">
        <EmptyState
          icon={<FiSquare />}
          title="Pop-up not found"
          description="It may have been deleted."
          action={<Button href="/admin/edit/update-pop-up">All pop-ups</Button>}
        />
      </Section>
    );
  } else {
    body = (
      <PopUpForm
        key={`${popUp.id}:${formKey}`}
        mode="edit"
        popUp={popUp}
        clockOffset={data?.clockOffset || 0}
        onReload={reload}
        onSaved={() => {
          toast.success('Pop-up saved');
          router.push('/admin/edit/update-pop-up');
        }}
      />
    );
  }

  const status = popUp ? STATUS[statusAt(popUp, Date.now() + (data?.clockOffset || 0))] : null;

  return (
    <AdminPage title="Edit pop-up" width="form">
      <PageHeader
        eyebrow={back}
        title={popUp ? popUp.title : 'Edit pop-up'}
        badge={status && <Badge tone={status.tone} dot>{status.label}</Badge>}
        description="Changes show on the storefront as soon as you save."
      />
      {body}
    </AdminPage>
  );
};

export default EditPopUp;
