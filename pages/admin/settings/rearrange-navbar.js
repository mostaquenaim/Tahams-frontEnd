import { useEffect, useMemo, useState } from 'react';
import { DragDropContext, Droppable, Draggable } from 'react-beautiful-dnd';
import toast from 'react-hot-toast';
import { FiCheck, FiEdit2, FiEye, FiEyeOff, FiFolder, FiMenu, FiPlus, FiSave, FiTrash2, FiX } from 'react-icons/fi';
import useAxiosSecure from '../../../Hooks/useAxiosSecure';
import useMenuManage from '../../../Hooks/useMenuManage';
import useConfirm from '../../../components/Admin/useConfirm';
import { useAdminAccess } from '../../../Contexts/AdminAccessContext';
import { P } from '../../../utils/adminAccess';
import {
  AdminPage,
  Badge,
  Button,
  EmptyState,
  IconButton,
  Input,
  PageHeader,
  Section,
  cx,
  getErrorMessage,
} from '../../../components/Admin';

// The site menu (backend docs/MENU.md): menu groups, and the order of
// everything in the menu's top row and inside each group.
//   top row = groups + series without a group, by serial
//   group   = its series, by serial

const bySerial = (a, b) => a.serial - b.serial || a.id - b.id;

const initialOrder = (groups, series) => {
  const top = [
    ...groups.map((g) => ({ type: 'group', id: g.id, serial: g.serial })),
    ...series.filter((s) => s.navGroupId == null).map((s) => ({ type: 'series', id: s.id, serial: s.serial })),
  ]
    .sort((a, b) => a.serial - b.serial || (a.type === b.type ? a.id - b.id : a.type === 'group' ? -1 : 1))
    .map(({ type, id }) => ({ type, id }));
  const inGroups = {};
  groups.forEach((g) => {
    inGroups[g.id] = series.filter((s) => s.navGroupId === g.id).sort(bySerial).map((s) => s.id);
  });
  return { top, inGroups };
};

const move = (list, from, to) => {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

const SiteMenu = () => {
  const axiosSecure = useAxiosSecure();
  const { groups, series, isPending, refresh } = useMenuManage();
  const canDelete = useAdminAccess().can(P.CATALOG_DELETE);
  const [confirm, confirmDialog] = useConfirm();

  const [order, setOrder] = useState({ top: [], inGroups: {} });
  const [saving, setSaving] = useState(false);
  const [newGroup, setNewGroup] = useState('');
  const [adding, setAdding] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editName, setEditName] = useState('');
  const [busyId, setBusyId] = useState(null);

  const server = useMemo(() => initialOrder(groups, series), [groups, series]);
  useEffect(() => {
    if (!isPending) setOrder(server);
  }, [server, isPending]);

  const isDirty = JSON.stringify(order) !== JSON.stringify(server);
  const groupsById = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);
  const seriesById = useMemo(() => new Map(series.map((s) => [s.id, s])), [series]);

  const run = async (id, work, success) => {
    setBusyId(id);
    try {
      await work();
      if (success) toast.success(success);
      await refresh();
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err, 'That did not work. Please try again.'));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const addGroup = async (e) => {
    e.preventDefault();
    if (!newGroup.trim()) return;
    setAdding(true);
    const ok = await run(null, () => axiosSecure.post('/admin/menu/groups', { name: newGroup }), 'Group added');
    setAdding(false);
    if (ok) setNewGroup('');
  };

  const saveName = async (group) => {
    const ok = await run(group.id, () => axiosSecure.put(`/admin/menu/groups/${group.id}`, { name: editName }), 'Group renamed');
    if (ok) setEditId(null);
  };

  const toggleHidden = (group) =>
    run(
      group.id,
      () => axiosSecure.put(`/admin/menu/groups/${group.id}`, { hideInMenu: !group.hideInMenu }),
      group.hideInMenu ? `${group.name} is in the menu again` : `${group.name} is hidden from the menu`,
    );

  const removeGroup = async (group) => {
    const yes = await confirm({
      title: `Delete the group "${group.name}"?`,
      description: `Its page /categories/${group.slug} will stop working. A group can only be deleted once it has no series.`,
      confirmLabel: 'Delete group',
    });
    if (yes) await run(group.id, () => axiosSecure.delete(`/admin/menu/groups/${group.id}`), 'Group deleted');
  };

  const handleDragEnd = (result) => {
    if (!result.destination || result.destination.index === result.source.index) return;
    if (result.destination.droppableId !== result.source.droppableId) return;
    const { droppableId } = result.source;
    setOrder((current) => {
      if (droppableId === 'top') return { ...current, top: move(current.top, result.source.index, result.destination.index) };
      const groupId = Number(droppableId.replace('group-', ''));
      return {
        ...current,
        inGroups: {
          ...current.inGroups,
          [groupId]: move(current.inGroups[groupId] || [], result.source.index, result.destination.index),
        },
      };
    });
  };

  const saveOrder = async () => {
    setSaving(true);
    const ok = await run(
      'order',
      () =>
        axiosSecure.put('/admin/menu/order', {
          top: order.top,
          groups: Object.entries(order.inGroups).map(([id, list]) => ({ id: Number(id), series: list })),
        }),
      'Menu order saved',
    );
    setSaving(false);
    return ok;
  };

  const SeriesRow = ({ s, index }) => (
    <Draggable draggableId={`series-${s.id}`} index={index}>
      {(drag, snapshot) => (
        <li
          ref={drag.innerRef}
          {...drag.draggableProps}
          {...drag.dragHandleProps}
          className={cx(
            'flex select-none items-center gap-3 rounded-lg border bg-white px-3 py-2 text-sm',
            snapshot.isDragging ? 'border-gray-300 shadow-lg' : 'border-gray-200 hover:border-gray-300',
          )}
        >
          <FiMenu className="h-4 w-4 shrink-0 text-gray-400" />
          <span className="min-w-0 flex-1 truncate text-gray-900">{s.name}</span>
          {s.hideInMenu && <Badge>Hidden</Badge>}
        </li>
      )}
    </Draggable>
  );

  return (
    <AdminPage title="Site menu" width="form">
      {confirmDialog}
      <PageHeader
        title="Site menu"
        description="Menu groups (like Men or Lumina by Tahams) hold several series under one heading. Drag to set the order of the menu. Which group a series is in, and whether it shows, is set on the Series page; labels like Elite / Regular are set on the Categories page."
      />

      <Section title="Menu groups" icon={<FiFolder />}>
        <form onSubmit={addGroup} className="mb-4 flex gap-2">
          <Input
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value)}
            placeholder="New group name, e.g. Men"
            maxLength={40}
            aria-label="New group name"
          />
          <Button type="submit" variant="primary" icon={<FiPlus />} loading={adding} disabled={!newGroup.trim()}>
            Add group
          </Button>
        </form>
        {groups.length === 0 ? (
          <p className="text-sm text-gray-500">No groups yet. Series without a group show on their own in the menu.</p>
        ) : (
          <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
            {groups.map((group) => (
              <li key={group.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
                {editId === group.id ? (
                  <div className="flex flex-1 items-center gap-1">
                    <Input
                      size="sm"
                      autoFocus
                      value={editName}
                      maxLength={40}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveName(group);
                        if (e.key === 'Escape') setEditId(null);
                      }}
                      aria-label="Group name"
                      className="w-56"
                    />
                    <IconButton label="Save name" icon={<FiCheck />} variant="ghost-success" onClick={() => saveName(group)} />
                    <IconButton label="Cancel" icon={<FiX />} onClick={() => setEditId(null)} />
                  </div>
                ) : (
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-gray-900">{group.name}</p>
                    <p className="text-xs text-gray-500">
                      /categories/{group.slug} · {group.seriesCount} series
                    </p>
                  </div>
                )}
                {group.hideInMenu && <Badge>Hidden</Badge>}
                <div className="flex gap-0.5">
                  <IconButton
                    label="Rename"
                    icon={<FiEdit2 />}
                    onClick={() => {
                      setEditId(group.id);
                      setEditName(group.name);
                    }}
                  />
                  <IconButton
                    label={group.hideInMenu ? 'Show in menu' : 'Hide from menu'}
                    icon={group.hideInMenu ? <FiEye /> : <FiEyeOff />}
                    disabled={busyId === group.id}
                    onClick={() => toggleHidden(group)}
                  />
                  {canDelete && (
                    <IconButton
                      label="Delete group"
                      icon={<FiTrash2 />}
                      variant="ghost-danger"
                      disabled={busyId === group.id}
                      onClick={() => removeGroup(group)}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Menu order"
        icon={<FiMenu />}
        actions={
          <div className="flex items-center gap-2">
            {isDirty && <Badge tone="warning">Unsaved changes</Badge>}
            {isDirty && (
              <Button variant="ghost" onClick={() => setOrder(server)} disabled={saving}>
                Reset
              </Button>
            )}
            <Button variant="primary" icon={<FiSave />} loading={saving} disabled={!isDirty} onClick={saveOrder}>
              Save order
            </Button>
          </div>
        }
        bodyClassName="p-2"
      >
        {isPending ? (
          <ul className="space-y-1.5 p-1" aria-busy="true">
            {Array.from({ length: 6 }, (_, index) => (
              <li key={index} className="h-11 animate-pulse rounded-lg bg-gray-100" />
            ))}
          </ul>
        ) : order.top.length === 0 ? (
          <EmptyState
            icon={<FiMenu />}
            title="Nothing in the menu yet"
            description="Add a series and it will show up here."
            action={
              <Button href="/admin/add/add-series" variant="secondary">
                Add series
              </Button>
            }
          />
        ) : (
          <DragDropContext onDragEnd={handleDragEnd}>
            <Droppable droppableId="top" type="top">
              {(provided) => (
                <ul className="space-y-1.5 p-1" {...provided.droppableProps} ref={provided.innerRef}>
                  {order.top.map((item, index) => {
                    const group = item.type === 'group' ? groupsById.get(item.id) : null;
                    const s = item.type === 'series' ? seriesById.get(item.id) : null;
                    if (!group && !s) return null;
                    return (
                      <Draggable key={`${item.type}-${item.id}`} draggableId={`${item.type}-${item.id}`} index={index}>
                        {(drag, snapshot) => (
                          <li
                            ref={drag.innerRef}
                            {...drag.draggableProps}
                            className={cx(
                              'rounded-lg border bg-white text-sm',
                              snapshot.isDragging ? 'border-gray-300 shadow-lg' : 'border-gray-200 hover:border-gray-300',
                            )}
                          >
                            <div {...drag.dragHandleProps} className="flex select-none items-center gap-3 px-3 py-2.5">
                              <FiMenu className="h-4 w-4 shrink-0 text-gray-400" />
                              <span className="w-6 shrink-0 text-xs tabular-nums text-gray-400">{index + 1}</span>
                              <span className="min-w-0 flex-1 truncate font-medium text-gray-900">
                                {(group || s).name}
                              </span>
                              {group && <Badge tone="info">Group</Badge>}
                              {(group || s).hideInMenu && <Badge>Hidden</Badge>}
                            </div>
                            {group && (
                              <Droppable droppableId={`group-${group.id}`} type={`group-${group.id}`}>
                                {(inner) => (
                                  <ul
                                    className="space-y-1.5 px-3 pb-3 pl-12"
                                    {...inner.droppableProps}
                                    ref={inner.innerRef}
                                  >
                                    {(order.inGroups[group.id] || []).map((id, i) =>
                                      seriesById.get(id) ? <SeriesRow key={id} s={seriesById.get(id)} index={i} /> : null,
                                    )}
                                    {(order.inGroups[group.id] || []).length === 0 && (
                                      <li className="text-xs text-gray-400">
                                        No series yet: choose this group for a series on the Series page.
                                      </li>
                                    )}
                                    {inner.placeholder}
                                  </ul>
                                )}
                              </Droppable>
                            )}
                          </li>
                        )}
                      </Draggable>
                    );
                  })}
                  {provided.placeholder}
                </ul>
              )}
            </Droppable>
          </DragDropContext>
        )}
      </Section>
    </AdminPage>
  );
};

export default SiteMenu;
