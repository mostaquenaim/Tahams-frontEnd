import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import toast from 'react-hot-toast';
import { FiAlertTriangle, FiDroplet, FiEdit2, FiLayers, FiMaximize2, FiPlus, FiTrash2 } from 'react-icons/fi';
import { useAdminAccess } from '../../../Contexts/AdminAccessContext';
import { P } from '../../../utils/adminAccess';
import {
  useAttributeList,
  useDeleteAttribute,
  useSaveAttribute,
} from '../../../Hooks/useAttributes';
import {
  ATTRIBUTE_TABS,
  MAX_NAME_LENGTH,
  attributeErrors,
  cleanName,
  duplicateIds,
  kindInfo,
  normalizeColorCode,
  productsLabel,
} from '../../../utils/attributes';
import {
  AdminPage,
  Alert,
  Badge,
  Button,
  Field,
  IconButton,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  SkeletonRows,
  TBody,
  THead,
  Table,
  TableCard,
  TableEmpty,
  TableFooter,
  Tabs,
  Td,
  Th,
  Tr,
  getErrorMessage,
} from '../../../components/Admin';

// Colours, sizes and fabrics in one place: add, rename, delete. The backend
// refuses duplicates (whatever the capitals) and deleting anything a product
// still uses; this page says so up front (utils/attributes.js).

const TAB_ICONS = { colors: <FiDroplet />, sizes: <FiMaximize2 />, fabrics: <FiLayers /> };

function Swatch({ code }) {
  const valid = normalizeColorCode(code);
  return (
    <span
      className="inline-block h-5 w-5 shrink-0 rounded-full border border-gray-300"
      style={valid ? { backgroundColor: valid } : undefined}
      aria-hidden="true"
    />
  );
}

// Add or edit one. `editing`: the row, or null to add.
function AttributeFormModal({ kind, open, editing, rows, onClose }) {
  const info = kindInfo(kind);
  const save = useSaveAttribute(kind);
  const [name, setName] = useState('');
  const [colorCode, setColorCode] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? '');
    // a new colour starts with no code (black would clash with "Black")
    setColorCode(editing?.colorCode ?? '');
    setSubmitted(false);
    save.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, kind]);

  // Duplicates show as soon as they are typed; empty fields after a submit.
  const all = attributeErrors(kind, { name, colorCode }, rows, editing);
  const errors = submitted
    ? all
    : Object.fromEntries(Object.entries(all).filter(([, m]) => /already/.test(m)));

  const submit = (e) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(all).length) return;
    const body = { name: cleanName(name) };
    if (kind === 'colors') {
      body.colorCode =
        editing && colorCode.trim() === editing.colorCode
          ? editing.colorCode
          : normalizeColorCode(colorCode);
    }
    save.mutate(
      { id: editing?.id, ...body },
      {
        onSuccess: (row) => {
          toast.success(editing ? `Saved "${row.name}".` : `Added the ${info.one} "${row.name}".`);
          onClose();
        },
      },
    );
  };

  const picker = normalizeColorCode(colorCode) || '#000000';

  return (
    <Modal
      open={open}
      onClose={save.isPending ? undefined : onClose}
      title={editing ? `Edit ${info.one}` : `Add ${info.one}`}
      description={
        editing && editing.productCount > 0
          ? `${productsLabel(editing.productCount)} use${editing.productCount === 1 ? 's' : ''} this ${info.one}; they show the new ${kind === 'colors' ? 'name and colour' : 'name'} at once.`
          : undefined
      }
      footer={
        <>
          <Button onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="attribute-form" loading={save.isPending}>
            {editing ? 'Save' : `Add ${info.one}`}
          </Button>
        </>
      }
    >
      <form id="attribute-form" onSubmit={submit} noValidate className="space-y-4">
        <Field
          label="Name"
          htmlFor="attribute-name"
          required
          error={errors.name}
          hint={`Up to ${MAX_NAME_LENGTH} characters.`}
        >
          <Input
            id="attribute-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_NAME_LENGTH + 10}
            placeholder={kind === 'colors' ? 'e.g. Navy Blue' : kind === 'sizes' ? 'e.g. XL' : 'e.g. Cotton'}
            autoFocus
            className="w-full"
          />
        </Field>
        {kind === 'colors' && (
          <Field label="Colour" htmlFor="attribute-code" required error={errors.colorCode}>
            <div className="flex items-center gap-3">
              <input
                type="color"
                aria-label="Pick the colour"
                value={picker}
                onChange={(e) => setColorCode(e.target.value.toUpperCase())}
                className="h-9 w-12 cursor-pointer rounded border border-gray-200 bg-white p-0.5"
              />
              <Input
                id="attribute-code"
                value={colorCode}
                onChange={(e) => setColorCode(e.target.value)}
                placeholder="#1A2B3C"
                className="w-36 font-mono"
              />
            </div>
          </Field>
        )}
        <Alert tone="danger">
          {save.isError && getErrorMessage(save.error, `Could not save the ${info.one}.`)}
        </Alert>
      </form>
    </Modal>
  );
}

// "Delete X?" — or, when products use it, why it can't be.
function DeleteModal({ kind, row, onClose }) {
  const info = kindInfo(kind);
  const del = useDeleteAttribute(kind);
  useEffect(() => {
    if (row) del.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row]);
  const inUse = row?.productCount > 0;

  return (
    <Modal
      open={!!row}
      onClose={del.isPending ? undefined : onClose}
      icon={inUse ? <FiAlertTriangle /> : <FiTrash2 />}
      tone={inUse ? 'warning' : 'danger'}
      title={inUse ? `"${row?.name}" can't be deleted` : `Delete the ${info.one} "${row?.name}"?`}
      footer={
        inUse ? (
          <Button onClick={onClose}>OK</Button>
        ) : (
          <>
            <Button onClick={onClose} disabled={del.isPending}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={del.isPending}
              onClick={() =>
                del.mutate(
                  { id: row.id },
                  {
                    onSuccess: () => {
                      toast.success(`Deleted the ${info.one} "${row.name}".`);
                      onClose();
                    },
                  },
                )
              }
            >
              Delete
            </Button>
          </>
        )
      }
    >
      {inUse ? (
        <p className="text-sm text-gray-700">
          {productsLabel(row.productCount)} still use{row.productCount === 1 ? 's' : ''} it
          (including hidden and combined products). Change {row.productCount === 1 ? 'that product' : 'those products'} first,
          or rename this {info.one} instead.
        </p>
      ) : (
        <p className="text-sm text-gray-700">
          No product uses it. It is removed from the list for good.
        </p>
      )}
      <Alert tone="danger" className="mt-3">
        {del.isError && getErrorMessage(del.error, `Could not delete the ${info.one}.`)}
      </Alert>
    </Modal>
  );
}

const ManageAttributes = () => {
  const router = useRouter();
  const kind = ATTRIBUTE_TABS.some((t) => t.value === router.query.tab) ? router.query.tab : 'colors';
  const info = kindInfo(kind);
  const { can } = useAdminAccess();
  const canDelete = can(P.CATALOG_DELETE);

  const list = useAttributeList(kind);
  const rows = useMemo(() => list.data || [], [list.data]);
  const dupes = useMemo(() => duplicateIds(rows), [rows]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ open: false, editing: null });
  const [deleting, setDeleting] = useState(null);

  const term = search.trim().toLowerCase();
  const shown = term
    ? rows.filter((r) => `${r.name} ${r.colorCode || ''}`.toLowerCase().includes(term))
    : rows;

  const switchTab = (value) => {
    setSearch('');
    router.replace({ pathname: router.pathname, query: { tab: value } }, undefined, { shallow: true });
  };

  const cols = kind === 'colors' ? 4 : 3;

  return (
    <AdminPage title="Manage attributes">
      <PageHeader
        title="Manage attributes"
        description="The colours, sizes and fabrics products are made in. Names must be different, whatever the capitals; anything a product uses can't be deleted."
        actions={
          <Button variant="primary" icon={<FiPlus />} onClick={() => setForm({ open: true, editing: null })}>
            Add {info.one}
          </Button>
        }
      />

      <Tabs
        value={kind}
        onChange={switchTab}
        tabs={ATTRIBUTE_TABS.map((t) => ({ value: t.value, label: t.label, icon: TAB_ICONS[t.value] }))}
      />

      {dupes.size > 0 && (
        <Alert tone="warning" className="mb-4">
          Some {info.many} share a name (saved before names had to differ). Rename one of each pair, or
          delete the one no product uses.
        </Alert>
      )}

      <TableCard
        toolbar={<SearchInput value={search} onValueChange={setSearch} placeholder={`Search ${info.many}...`} />}
        footer={
          !list.isPending && (
            <TableFooter>
              {shown.length} of {rows.length} {info.many}
            </TableFooter>
          )
        }
      >
        <Table>
          <THead>
            <Th>Name</Th>
            {kind === 'colors' && <Th>Colour</Th>}
            <Th>Used by</Th>
            <Th align="right">Actions</Th>
          </THead>
          <TBody>
            {list.isPending ? (
              <SkeletonRows rows={5} cols={cols} />
            ) : list.isError ? (
              <TableEmpty
                colSpan={cols}
                icon={<FiAlertTriangle />}
                title={`Could not load the ${info.many}`}
                description={getErrorMessage(list.error, 'Please try again.')}
                action={<Button onClick={() => list.refetch()}>Try again</Button>}
              />
            ) : shown.length === 0 ? (
              <TableEmpty
                colSpan={cols}
                icon={TAB_ICONS[kind]}
                title={term ? `No ${info.many} found` : `No ${info.many} yet`}
                description={term ? 'Try a different search.' : `Add the first ${info.one}.`}
              />
            ) : (
              shown.map((row) => (
                <Tr key={row.id}>
                  <Td nowrap>
                    <span className="font-medium text-gray-900">{row.name}</span>
                    {dupes.has(row.id) && (
                      <Badge tone="warning" className="ml-2">
                        Same name as another
                      </Badge>
                    )}
                  </Td>
                  {kind === 'colors' && (
                    <Td nowrap>
                      <span className="flex items-center gap-2">
                        <Swatch code={row.colorCode} />
                        <span className="font-mono text-xs text-gray-500">{row.colorCode}</span>
                      </span>
                    </Td>
                  )}
                  <Td nowrap className="tabular-nums text-gray-600">
                    {row.productCount > 0 ? productsLabel(row.productCount) : <span className="text-gray-400">Not used</span>}
                  </Td>
                  <Td align="right" nowrap>
                    <span className="inline-flex gap-1">
                      <IconButton
                        label={`Edit ${row.name}`}
                        icon={<FiEdit2 />}
                        onClick={() => setForm({ open: true, editing: row })}
                      />
                      {canDelete && (
                        <IconButton
                          label={
                            row.productCount > 0
                              ? `Used by ${productsLabel(row.productCount)}: can't be deleted`
                              : `Delete ${row.name}`
                          }
                          variant="ghost-danger"
                          icon={<FiTrash2 />}
                          onClick={() => setDeleting(row)}
                        />
                      )}
                    </span>
                  </Td>
                </Tr>
              ))
            )}
          </TBody>
        </Table>
      </TableCard>

      <AttributeFormModal
        kind={kind}
        open={form.open}
        editing={form.editing}
        rows={rows}
        onClose={() => setForm({ open: false, editing: form.editing })}
      />
      <DeleteModal kind={kind} row={deleting} onClose={() => setDeleting(null)} />
    </AdminPage>
  );
};

export default ManageAttributes;
