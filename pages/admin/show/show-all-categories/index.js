import { useState } from "react";
import Swal from "sweetalert2";
import { FiCheck, FiEdit2, FiEye, FiEyeOff, FiFolder, FiPlus, FiTrash2, FiX } from "react-icons/fi";
import useAxiosSecure from "../../../../Hooks/useAxiosSecure";
import useLoadSubCategories from "../../../../Hooks/useLoadSubCategories";
import useMenuManage from "../../../../Hooks/useMenuManage";
import useConfirm from "../../../../components/Admin/useConfirm";
import LabelsEditor from "../../../../components/Admin/LabelsEditor";
import toast from "react-hot-toast";
import { FiTag } from "react-icons/fi";
import { useAdminAccess } from "../../../../Contexts/AdminAccessContext";
import { P } from "../../../../utils/adminAccess";
import {
    AdminPage,
    Badge,
    Button,
    Checkbox,
    IconButton,
    Input,
    PageHeader,
    SearchInput,
    Select,
    SelectionBar,
    SkeletonRows,
    TBody,
    THead,
    Table,
    TableCard,
    TableEmpty,
    TableFooter,
    Td,
    Th,
    Tr,
    cx,
    getErrorMessage,
} from "../../../../components/Admin";

const ShowAllCategories = () => {
    const axiosSecure = useAxiosSecure();
    const [categories, refetch, isPending] = useLoadSubCategories();
    const canDelete = useAdminAccess().can(P.CATALOG_DELETE);

    const [editId, setEditId] = useState(null);
    const [selectedIds, setSelectedIds] = useState([]);
    const [nameEdits, setNameEdits] = useState({});
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedParent, setSelectedParent] = useState('');
    const { series: allSeries, groups, categories: menuCategories, refresh: refreshMenu } = useMenuManage();
    const [confirm, confirmDialog] = useConfirm();
    const [labelsForId, setLabelsForId] = useState(null);
    const [movingId, setMovingId] = useState(null);

    const menuCategory = (id) => menuCategories.find((c) => c.id === id);
    // "Adults (Men)": two series can share a name.
    const seriesName = (s) => {
        const group = groups.find((g) => g.id === s?.navGroupId);
        return s ? (group ? `${s.name} (${group.name})` : s.name) : '';
    };

    // A category to another series, with its labels and product types.
    const handleMove = async (cat, value) => {
        const target = allSeries.find((s) => s.id === Number(value));
        if (!target || target.id === cat.category?.id) return;
        const yes = await confirm({
            title: `Move ${cat.name} to ${seriesName(target)}?`,
            description: `Its product types, their products and its menu labels go with it. Its products then show on ${seriesName(target)}'s page instead of ${cat.category?.name || 'its current series'}'s.`,
            confirmLabel: 'Move',
            tone: 'neutral',
        });
        if (!yes) return;
        setMovingId(cat.id);
        try {
            await axiosSecure.put(`/admin/menu/categories/${cat.id}/series`, { seriesId: target.id });
            await Promise.all([refetch(), refreshMenu()]);
            toast.success(`${cat.name} moved to ${seriesName(target)}`);
        } catch (error) {
            Swal.fire("Not moved", getErrorMessage(error, "Please try again."), "error");
        } finally {
            setMovingId(null);
        }
    };

    const handleDelete = async (ids) => {
        const confirm = await Swal.fire({
            title: `Delete ${ids.length > 1 ? 'these categories' : 'this category'}?`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#d33",
            cancelButtonColor: "#3085d6",
            confirmButtonText: "Yes, delete",
        });

        if (!confirm.isConfirmed) return;

        try {
            await Promise.all(
                ids.map((id) =>
                    axiosSecure.delete(`/admin/delete-sub-category/${id}`)
                )
            );

            Swal.fire("Deleted!", "Selected categories deleted.", "success");
            setSelectedIds([]);
            refetch();
        } catch (error) {
            console.error(error);
            Swal.fire("Error", "Failed to delete.", "error");
        }
    };

    // The endpoint toggles each category; `action` only picks the wording.
    const handleDisableOrEnable = async (ids, action = 'disable') => {
        const verb = action === 'enable' ? 'Enable' : 'Disable';
        const confirm = await Swal.fire({
            title: `${verb} ${ids.length > 1 ? 'these categories' : 'this category'}?`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#d33",
            confirmButtonText: `Yes, ${verb.toLowerCase()}`,
        });

        if (!confirm.isConfirmed) return;

        try {
            await Promise.all(
                ids.map((id) =>
                    axiosSecure.put(`/admin/disable-or-enable-sub-category/${id}`, {})
                )
            );

            Swal.fire(`${verb}d!`, `Selected categories ${verb.toLowerCase()}d.`, "success");
            setSelectedIds([]);
            refetch();
        } catch (error) {
            console.error(error);
            Swal.fire("Error", `Failed to ${verb.toLowerCase()}.`, "error");
        }
    };

    const handleStartEdit = (id, currentName) => {
        setEditId(id);
        setNameEdits({ ...nameEdits, [id]: currentName });
    };

    const handleCancelEdit = () => {
        setEditId(null);
    };

    const handleSaveEdit = async (id) => {
        const newName = nameEdits[id]?.trim();

        if (!newName) {
            return Swal.fire("Validation Error", "Category name cannot be empty.", "warning");
        }

        try {
            await axiosSecure.put(`/admin/updateSubCategory/${id}`, {
                name: newName,
            });

            await Swal.fire("Updated!", "Category name updated successfully.", "success");
            setEditId(null);
            refetch();
            refreshMenu();
        } catch (error) {
            console.error(error);
            Swal.fire("Error", getErrorMessage(error, "Failed to update category."), "error");
        }
    };

    // 🧠 Filtering
    const filteredCategories = categories?.filter(cat => {
        const nameMatch = cat.name?.toLowerCase().includes(searchTerm.toLowerCase());
        const parentMatch = cat.category?.name?.toLowerCase().includes(searchTerm.toLowerCase());
        const parentFilter = selectedParent ? cat.category?.name === selectedParent : true;
        return (nameMatch || parentMatch) && parentFilter;
    });

    // 🧠 Unique parent options for dropdown
    const parentOptions = Array.from(
        new Set(categories.map(cat => cat.category?.name).filter(Boolean))
    );

    const allFilteredSelected =
        filteredCategories.length > 0 &&
        selectedIds.length === filteredCategories.length;

    return (
        <AdminPage title="Categories">
            <PageHeader
                title="Categories"
                description="Rename, move to another series, enable or disable, and remove categories. Menu labels: headings like Elite and Regular that split a category's product types in the site menu."
                actions={
                    <Button variant="primary" icon={<FiPlus />} href="/admin/add/add-category">
                        Add category
                    </Button>
                }
            />

            <TableCard
                toolbar={
                    <>
                        <SearchInput
                            value={searchTerm}
                            onValueChange={setSearchTerm}
                            placeholder="Search by category or parent..."
                        />
                        <Select
                            value={selectedParent}
                            onValueChange={setSelectedParent}
                            width="w-full sm:w-56"
                            aria-label="Parent category"
                        >
                            <option value="">All parent categories</option>
                            {parentOptions.map((parent) => (
                                <option key={parent} value={parent}>
                                    {parent}
                                </option>
                            ))}
                        </Select>
                    </>
                }
                selectionBar={
                    selectedIds.length > 0 && (
                        <SelectionBar count={selectedIds.length} onClear={() => setSelectedIds([])}>
                            <Button size="sm" icon={<FiEyeOff />} onClick={() => handleDisableOrEnable(selectedIds)}>
                                Disable
                            </Button>
                            {canDelete && (
                                <Button size="sm" variant="ghost-danger" icon={<FiTrash2 />} onClick={() => handleDelete(selectedIds)}>
                                    Delete
                                </Button>
                            )}
                        </SelectionBar>
                    )
                }
                footer={
                    !isPending && (
                        <TableFooter>
                            {filteredCategories.length} of {categories.length} categories
                        </TableFooter>
                    )
                }
            >
                <Table>
                    <THead>
                        <Th className="w-10">
                            <Checkbox
                                aria-label="Select all categories"
                                checked={allFilteredSelected}
                                onChange={(e) => {
                                    if (e.target.checked) {
                                        setSelectedIds(filteredCategories.map((cat) => cat.id));
                                    } else {
                                        setSelectedIds([]);
                                    }
                                }}
                            />
                        </Th>
                        <Th className="w-16">ID</Th>
                        <Th>Name</Th>
                        <Th>Series</Th>
                        <Th>Menu labels</Th>
                        <Th>Status</Th>
                        <Th align="right">Actions</Th>
                    </THead>
                    <TBody>
                        {isPending ? (
                            <SkeletonRows rows={8} cols={7} />
                        ) : filteredCategories.length === 0 ? (
                            <TableEmpty
                                colSpan={7}
                                icon={<FiFolder />}
                                title="No categories found"
                                description="Try a different search or parent category."
                            />
                        ) : (
                            filteredCategories.map((cat) => {
                                const isSelected = selectedIds.includes(cat.id);
                                const isActive = cat.isDisabled == false;

                                return (
                                    <Tr key={cat.id} className={cx(isSelected && 'bg-gray-50')}>
                                        <Td>
                                            <Checkbox
                                                aria-label={`Select ${cat.name}`}
                                                checked={isSelected}
                                                onChange={(e) => {
                                                    const updated = e.target.checked
                                                        ? [...selectedIds, cat.id]
                                                        : selectedIds.filter((id) => id !== cat.id);
                                                    setSelectedIds(updated);
                                                }}
                                            />
                                        </Td>
                                        <Td nowrap className="tabular-nums text-gray-500">{cat.id}</Td>
                                        <Td nowrap>
                                            {editId === cat.id ? (
                                                <div className="flex items-center gap-1">
                                                    <Input
                                                        size="sm"
                                                        autoFocus
                                                        value={nameEdits[cat.id]}
                                                        onChange={(e) =>
                                                            setNameEdits({
                                                                ...nameEdits,
                                                                [cat.id]: e.target.value,
                                                            })
                                                        }
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') handleSaveEdit(cat.id);
                                                            if (e.key === 'Escape') handleCancelEdit();
                                                        }}
                                                        aria-label="Category name"
                                                        className="w-48"
                                                    />
                                                    <IconButton label="Save" icon={<FiCheck />} variant="ghost-success" onClick={() => handleSaveEdit(cat.id)} />
                                                    <IconButton label="Cancel" icon={<FiX />} onClick={handleCancelEdit} />
                                                </div>
                                            ) : (
                                                <span className="font-medium text-gray-900">{cat.name}</span>
                                            )}
                                        </Td>
                                        <Td nowrap>
                                            <Select
                                                size="sm"
                                                width="w-52"
                                                value={cat.category?.id ?? ''}
                                                onValueChange={(value) => handleMove(cat, value)}
                                                disabled={movingId === cat.id || allSeries.length === 0}
                                                aria-label={`Series of ${cat.name}`}
                                            >
                                                {!cat.category && <option value="">—</option>}
                                                {allSeries.map((s) => (
                                                    <option key={s.id} value={s.id}>{seriesName(s)}</option>
                                                ))}
                                            </Select>
                                        </Td>
                                        <Td>
                                            <div className="flex flex-wrap items-center gap-1">
                                                {(menuCategory(cat.id)?.labels || []).length === 0 ? (
                                                    <span className="text-xs text-gray-400">None</span>
                                                ) : (
                                                    menuCategory(cat.id).labels.map((label) => (
                                                        <Badge key={label.id} tone={label.isDefault ? 'info' : 'neutral'}>
                                                            {label.name}{label.isDefault ? ' (default)' : ''}
                                                        </Badge>
                                                    ))
                                                )}
                                                <IconButton
                                                    label="Edit menu labels"
                                                    size="sm"
                                                    icon={<FiTag />}
                                                    onClick={() => setLabelsForId(cat.id)}
                                                />
                                            </div>
                                        </Td>
                                        <Td nowrap>
                                            {isActive ? (
                                                <Badge tone="success" dot>Active</Badge>
                                            ) : (
                                                <Badge dot>Disabled</Badge>
                                            )}
                                        </Td>
                                        <Td nowrap align="right">
                                            <div className="flex justify-end gap-0.5">
                                                <IconButton
                                                    label="Rename"
                                                    icon={<FiEdit2 />}
                                                    onClick={() => handleStartEdit(cat.id, cat.name)}
                                                />
                                                {isActive ? (
                                                    <IconButton
                                                        label="Disable"
                                                        icon={<FiEyeOff />}
                                                        onClick={() => handleDisableOrEnable([cat.id], 'disable')}
                                                    />
                                                ) : (
                                                    <IconButton
                                                        label="Enable"
                                                        icon={<FiEye />}
                                                        variant="ghost-success"
                                                        onClick={() => handleDisableOrEnable([cat.id], 'enable')}
                                                    />
                                                )}
                                                {canDelete && (
                                                    <IconButton
                                                        label="Delete"
                                                        icon={<FiTrash2 />}
                                                        variant="ghost-danger"
                                                        onClick={() => handleDelete([cat.id])}
                                                    />
                                                )}
                                            </div>
                                        </Td>
                                    </Tr>
                                );
                            })
                        )}
                    </TBody>
                </Table>
            </TableCard>
            {confirmDialog}
            <LabelsEditor
                open={labelsForId != null && Boolean(menuCategory(labelsForId))}
                category={menuCategory(labelsForId)}
                seriesName={seriesName(allSeries.find((s) => s.id === menuCategory(labelsForId)?.seriesId))}
                onClose={() => setLabelsForId(null)}
                onChanged={refreshMenu}
                canDelete={canDelete}
            />
        </AdminPage>
    );

};

export default ShowAllCategories;
