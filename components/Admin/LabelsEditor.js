import { useState } from 'react';
import toast from 'react-hot-toast';
import { FiArrowDown, FiArrowUp, FiCheck, FiEdit2, FiPlus, FiStar, FiTrash2, FiX } from 'react-icons/fi';
import useAxiosSecure from '../../Hooks/useAxiosSecure';
import useConfirm from './useConfirm';
import { Badge, Button, IconButton, Input, Modal } from './AdminUI';
import { getErrorMessage } from './AdminForm';

// Menu labels of one category ("Elite", "Regular"), backend docs/MENU.md.
// With labels, the site menu lists the category's product types under them;
// a type without its own label goes under the default. No labels: one plain
// list. Labels with no types don't show in the menu.
//
// category: one of useMenuManage().categories; onChanged: reload after a save.
export default function LabelsEditor({ category, seriesName, open, onClose, onChanged, canDelete }) {
  const axiosSecure = useAxiosSecure();
  const [confirm, confirmDialog] = useConfirm();
  const [newName, setNewName] = useState('');
  const [editId, setEditId] = useState(null);
  const [editName, setEditName] = useState('');
  const [busy, setBusy] = useState(false);

  const labels = category?.labels || [];

  const run = async (work, success) => {
    setBusy(true);
    try {
      await work();
      if (success) toast.success(success);
      await onChanged();
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err, 'That did not work. Please try again.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const ok = await run(
      () => axiosSecure.post(`/admin/menu/categories/${category.id}/labels`, { name: newName }),
      labels.length === 0 ? `Label added. It is the default: every product type is under it for now.` : 'Label added',
    );
    if (ok) setNewName('');
  };

  const rename = async (label) => {
    const ok = await run(() => axiosSecure.put(`/admin/menu/labels/${label.id}`, { name: editName }), 'Label renamed');
    if (ok) setEditId(null);
  };

  const makeDefault = (label) =>
    run(() => axiosSecure.put(`/admin/menu/labels/${label.id}/default`), `${label.name} is now the default`);

  const shift = (index, by) => {
    const ids = labels.map((l) => l.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + by, 0, id);
    return run(() => axiosSecure.put(`/admin/menu/categories/${category.id}/label-order`, { ids }));
  };

  const remove = async (label) => {
    const fallback = labels.find((l) => l.isDefault && l.id !== label.id);
    const yes = await confirm({
      title: `Delete the label "${label.name}"?`,
      description: fallback
        ? `Its ${label.typeCount} product type(s) move to the default label, "${fallback.name}". No product is deleted.`
        : `It is the last label: ${category.name} goes back to one plain list without headings. No product is deleted.`,
      confirmLabel: 'Delete label',
    });
    if (yes) await run(() => axiosSecure.delete(`/admin/menu/labels/${label.id}`), 'Label deleted');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Menu labels: ${category?.name || ''}${seriesName ? ` (${seriesName})` : ''}`}
      description="Labels are headings in the site menu, like Elite and Regular. One is the default: product types without their own label go there. Choose each type's label on the Product types page. Without labels, the types show as one list."
      size="lg"
      footer={<Button onClick={onClose}>Done</Button>}
    >
      {confirmDialog}
      {labels.length === 0 ? (
        <p className="mb-4 text-sm text-gray-500">No labels: the menu shows this category&apos;s product types as one list.</p>
      ) : (
        <ul className="mb-4 divide-y divide-gray-100 rounded-lg border border-gray-200">
          {labels.map((label, index) => (
            <li key={label.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
              <div className="flex flex-col">
                <IconButton
                  label="Move up"
                  size="sm"
                  icon={<FiArrowUp />}
                  disabled={busy || index === 0}
                  onClick={() => shift(index, -1)}
                />
                <IconButton
                  label="Move down"
                  size="sm"
                  icon={<FiArrowDown />}
                  disabled={busy || index === labels.length - 1}
                  onClick={() => shift(index, 1)}
                />
              </div>
              {editId === label.id ? (
                <div className="flex flex-1 items-center gap-1">
                  <Input
                    size="sm"
                    autoFocus
                    maxLength={40}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') rename(label);
                      if (e.key === 'Escape') setEditId(null);
                    }}
                    aria-label="Label name"
                    className="w-48"
                  />
                  <IconButton label="Save name" icon={<FiCheck />} variant="ghost-success" onClick={() => rename(label)} />
                  <IconButton label="Cancel" icon={<FiX />} onClick={() => setEditId(null)} />
                </div>
              ) : (
                <div className="min-w-0 flex-1">
                  <span className="font-medium text-gray-900">{label.name}</span>
                  <span className="ml-2 text-xs text-gray-500">{label.typeCount} product type(s)</span>
                </div>
              )}
              {label.isDefault ? (
                <Badge tone="info">Default</Badge>
              ) : (
                <Button size="sm" variant="ghost" icon={<FiStar />} disabled={busy} onClick={() => makeDefault(label)}>
                  Make default
                </Button>
              )}
              <IconButton
                label="Rename"
                icon={<FiEdit2 />}
                onClick={() => {
                  setEditId(label.id);
                  setEditName(label.name);
                }}
              />
              {canDelete && (
                <IconButton
                  label={label.isDefault && labels.length > 1 ? 'Make another label the default first' : 'Delete label'}
                  icon={<FiTrash2 />}
                  variant="ghost-danger"
                  disabled={busy || (label.isDefault && labels.length > 1)}
                  onClick={() => remove(label)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex gap-2">
        <Input
          value={newName}
          maxLength={40}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={labels.length === 0 ? 'First label, e.g. Regular' : 'New label, e.g. Elite'}
          aria-label="New label name"
        />
        <Button type="submit" variant="primary" icon={<FiPlus />} loading={busy} disabled={!newName.trim()}>
          Add label
        </Button>
      </form>
    </Modal>
  );
}
