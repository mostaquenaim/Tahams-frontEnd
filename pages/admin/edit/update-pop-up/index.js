import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { FiClock, FiEdit2, FiPlus, FiSquare, FiTrash2 } from 'react-icons/fi';
import useAxiosSecure from '../../../../Hooks/useAxiosSecure';
import { LIVE_POP_UP_KEY, POP_UPS_KEY, usePopUpsAdmin } from '../../../../Hooks/usePopUps';
import { formatBd, formatBdClock, formatDuration, useNow } from '../../../../utils/bdTime';
import { STATUS, popUpImageUrl, statusAt } from '../../../../utils/popUpRules';
import {
  AdminPage,
  Badge,
  Button,
  EmptyState,
  IconButton,
  Modal,
  PageHeader,
  Section,
  Thumb,
  getErrorMessage,
} from '../../../../components/Admin';

// All storefront pop-ups: what's live now, what's next, and on/off/edit/
// delete. Statuses tick in real time from the server's clock (clockOffset),
// using the same rule as the backend. The backend enforces every rule
// (at most one live, no overlaps, versions), so this page can't break them.

const relativeText = (p, status, now) => {
  const start = Date.parse(p.startsAt);
  const end = Date.parse(p.endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'No start and end time set';
  if (status === 'live') return `Ends in ${formatDuration(end - now)}`;
  if (status === 'scheduled') return `Starts in ${formatDuration(start - now)}`;
  if (end <= now) return `Ended ${formatDuration(now - end)} ago`;
  if (start > now) return `Would start in ${formatDuration(start - now)}`;
  return `Would be showing now (ends in ${formatDuration(end - now)})`;
};

function PopUpRow({ popUp, status, now, busy, onToggle, onDelete }) {
  const end = Date.parse(popUp.endsAt);
  const canTurnOn = !popUp.enabled && Number.isFinite(end) && end > now;
  const meta = STATUS[status];

  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <Thumb src={popUpImageUrl(popUp.filename)} alt={popUp.title} fit="contain" className="h-14 w-14" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-medium text-gray-900">{popUp.title}</span>
            <Badge tone={meta.tone} dot>
              {meta.label}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs tabular-nums text-gray-600">
            {formatBd(popUp.startsAt)} → {formatBd(popUp.endsAt)}
          </p>
          <p className="text-xs text-gray-500">{relativeText(popUp, status, now)}</p>
          {popUp.url && <p className="mt-0.5 truncate text-xs text-sky-700">{popUp.url}</p>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:justify-end">
        {popUp.enabled ? (
          <Button size="sm" loading={busy} onClick={() => onToggle(popUp, false)}>
            Turn off
          </Button>
        ) : canTurnOn ? (
          <Button size="sm" variant="success" loading={busy} onClick={() => onToggle(popUp, true)}>
            Turn on
          </Button>
        ) : null}
        <Button size="sm" href={`/admin/edit/update-pop-up/${popUp.id}`} icon={<FiEdit2 />}>
          Edit
        </Button>
        <IconButton
          label={`Delete ${popUp.title}`}
          variant="ghost-danger"
          icon={<FiTrash2 />}
          onClick={() => onDelete(popUp)}
          disabled={busy}
        />
      </div>
    </li>
  );
}

const PopUps = () => {
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const { data, isPending, isError, error, refetch } = usePopUpsAdmin();
  const now = useNow(data?.clockOffset || 0, 1000);
  const [busyId, setBusyId] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const popUps = data?.popUps || [];
  const rows = popUps.map((p) => ({ popUp: p, status: statusAt(p, now) }));
  const live = rows.find((r) => r.status === 'live')?.popUp || null;
  const next = rows
    .filter((r) => r.status === 'scheduled')
    .sort((a, b) => Date.parse(a.popUp.startsAt) - Date.parse(b.popUp.startsAt))[0]?.popUp;

  const refreshAll = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: POP_UPS_KEY }),
      queryClient.invalidateQueries({ queryKey: LIVE_POP_UP_KEY }),
    ]);

  const toggle = async (popUp, enabled) => {
    setBusyId(popUp.id);
    try {
      await axiosSecure.patch(`/admin/pop-ups/${popUp.id}/enabled`, { enabled, version: popUp.version });
      toast.success(enabled ? `"${popUp.title}" is on` : `"${popUp.title}" is off`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not change the pop-up.'), { duration: 8000 });
    } finally {
      await refreshAll();
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await axiosSecure.delete(`/admin/pop-ups/${toDelete.id}`);
      toast.success(`"${toDelete.title}" deleted`);
      setToDelete(null);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not delete the pop-up.'));
    } finally {
      await refreshAll();
      setDeleting(false);
    }
  };

  return (
    <AdminPage title="Pop-ups" width="narrow">
      <PageHeader
        title="Pop-ups"
        description="The promotional pop-up on the home page. Only one can be on at a time; all times are Bangladesh time (GMT+6)."
        actions={
          <Button href="/admin/add/add-new-pop-up" variant="primary" icon={<FiPlus />}>
            New pop-up
          </Button>
        }
      />

      <div className="mb-4 flex items-center gap-2 text-xs text-gray-600">
        <FiClock className="h-3.5 w-3.5" />
        <span>
          Bangladesh time now: <strong className="tabular-nums">{formatBdClock(now)}</strong>
        </span>
      </div>

      {isPending ? (
        <div className="space-y-4" aria-busy="true">
          <div className="h-28 animate-pulse rounded-xl border border-gray-200 bg-white" />
          <div className="h-64 animate-pulse rounded-xl border border-gray-200 bg-white" />
        </div>
      ) : isError ? (
        <Section bodyClassName="p-0">
          <EmptyState
            icon={<FiSquare />}
            title="Could not load pop-ups"
            description={getErrorMessage(error, 'Please check your connection and try again.')}
            action={<Button onClick={() => refetch()}>Try again</Button>}
          />
        </Section>
      ) : popUps.length === 0 ? (
        <Section bodyClassName="p-0">
          <EmptyState
            icon={<FiSquare />}
            title="No pop-ups yet"
            description="Create one and choose when it starts and ends."
            action={
              <Button href="/admin/add/add-new-pop-up" variant="primary">
                New pop-up
              </Button>
            }
          />
        </Section>
      ) : (
        <div className="space-y-4">
          <Section title="On the storefront now">
            {live ? (
              <div className="flex items-center gap-4">
                <Thumb src={popUpImageUrl(live.filename)} alt={live.title} fit="contain" className="h-16 w-16" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-gray-900">{live.title}</p>
                  <p className="text-xs text-gray-600">
                    Showing until <span className="tabular-nums">{formatBd(live.endsAt)}</span> (
                    {formatDuration(Date.parse(live.endsAt) - now)} left)
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-600">Nothing is showing right now.</p>
            )}
            {next && (
              <p className="mt-3 border-t border-gray-100 pt-3 text-xs text-gray-600">
                Next: <strong>{next.title}</strong> starts at{' '}
                <span className="tabular-nums">{formatBd(next.startsAt)}</span> (in{' '}
                {formatDuration(Date.parse(next.startsAt) - now)}).
              </p>
            )}
          </Section>

          <Section
            title="All pop-ups"
            bodyClassName="p-0"
            actions={<span className="pr-1 text-xs text-gray-500">{popUps.length} total</span>}
          >
            <ul className="divide-y divide-gray-100">
              {rows.map(({ popUp, status }) => (
                <PopUpRow
                  key={popUp.id}
                  popUp={popUp}
                  status={status}
                  now={now}
                  busy={busyId === popUp.id}
                  onToggle={toggle}
                  onDelete={setToDelete}
                />
              ))}
            </ul>
          </Section>
        </div>
      )}

      <Modal
        open={!!toDelete}
        onClose={() => !deleting && setToDelete(null)}
        tone="danger"
        title={toDelete ? `Delete "${toDelete.title}"?` : ''}
        description={
          toDelete
            ? `${statusAt(toDelete, now) === 'live' ? 'It is showing on the storefront right now and will disappear immediately. ' : ''}Its image is deleted too. This can't be undone.`
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={confirmDelete}>
              Delete
            </Button>
          </>
        }
      />
    </AdminPage>
  );
};

export default PopUps;
