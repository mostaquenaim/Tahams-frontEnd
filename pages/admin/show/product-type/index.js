import { useState } from "react";
import Swal from "sweetalert2";
import { FiCheck, FiEdit2, FiImage, FiPlus, FiTrash2, FiType, FiUpload, FiX } from "react-icons/fi";
import useLoadSubSubCategories from "../../../../Hooks/useLoadSubSubCategories";
import useAxiosSecure from "../../../../Hooks/useAxiosSecure";
import useMenuManage from "../../../../Hooks/useMenuManage";
import useConfirm from "../../../../components/Admin/useConfirm";
import toast from "react-hot-toast";
import { useAdminAccess } from "../../../../Contexts/AdminAccessContext";
import { P } from "../../../../utils/adminAccess";
import {
    AdminPage,
    Button,
    FileInput,
    IconButton,
    Input,
    Modal,
    PageHeader,
    SearchInput,
    Select,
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
    getErrorMessage,
} from "../../../../components/Admin";
import { IMAGE_ACCEPT, imageFileProblem } from "../../../../utils/imageFiles";

const ProductType = () => {
    const [subSubCategories, refetch, isPending] = useLoadSubSubCategories();
    const [myfile, setMyFile] = useState('');
    const [editItem, setEditItem] = useState(-1);
    const [savingChart, setSavingChart] = useState(false);
    const [isShowImage, setIsShowImage] = useState(false);
    const [imageToShow, setImageToShow] = useState('');
    const [editNameItemId, setEditNameItemId] = useState(-1);
    const [nameEdits, setNameEdits] = useState({});
    const [searchTerm, setSearchTerm] = useState('');
    const [savingMenuId, setSavingMenuId] = useState(null);
    const { series: allSeries, groups, categories: menuCategories, refresh: refreshMenu } = useMenuManage();
    const [confirm, confirmDialog] = useConfirm();

    const menuCategory = (id) => menuCategories.find((c) => c.id === id);
    // "Adults (Men) › Winter": series names can repeat.
    const categoryPath = (c) => {
        const s = allSeries.find((x) => x.id === c?.seriesId);
        const g = groups.find((x) => x.id === s?.navGroupId);
        return [s ? (g ? `${s.name} (${g.name})` : s.name) : null, c?.name].filter(Boolean).join(' › ');
    };
    // Its label as the menu shows it: its own (if it belongs to its category) or the default.
    const shownLabelId = (item) => {
        const labels = menuCategory(item.category?.id)?.labels || [];
        if (labels.some((l) => l.id === item.navLabelId)) return item.navLabelId;
        return labels.find((l) => l.isDefault)?.id ?? null;
    };

    const saveMenu = async (item, work, done) => {
        setSavingMenuId(item.id);
        try {
            await work();
            await Promise.all([refetch(), refreshMenu()]);
            toast.success(done);
        } catch (error) {
            Swal.fire({ icon: 'error', title: 'Not saved', text: getErrorMessage(error, 'Please try again.') });
        } finally {
            setSavingMenuId(null);
        }
    };

    const handleLabelChange = (item, value) => {
        const labelId = Number(value);
        if (labelId === shownLabelId(item)) return;
        const label = menuCategory(item.category?.id)?.labels.find((l) => l.id === labelId);
        saveMenu(
            item,
            () => axiosSecure.put(`/admin/menu/types/${item.id}/label`, { labelId }),
            `${item.name} is now under ${label?.name || 'that label'}`,
        );
    };

    const handleMove = async (item, value) => {
        const target = menuCategory(Number(value));
        if (!target || target.id === item.category?.id) return;
        const yes = await confirm({
            title: `Move ${item.name} to ${categoryPath(target)}?`,
            description: 'Its products, stock and orders stay as they are; they just show under the new category (and its series page). It goes under the new category\'s default menu label.',
            confirmLabel: 'Move',
            tone: 'neutral',
        });
        if (!yes) return;
        saveMenu(
            item,
            () => axiosSecure.put(`/admin/menu/types/${item.id}/category`, { categoryId: target.id }),
            `${item.name} moved to ${categoryPath(target)}`,
        );
    };

    const axiosSecure = useAxiosSecure();
    const canDelete = useAdminAccess().can(P.CATALOG_DELETE);

    const handleEditSizeChart = async (item) => {
        if (editItem === item.id) {
            if (!myfile) {
                Swal.fire({ icon: 'info', title: 'Choose a size chart image first.' });
                return;
            }
            const problem = imageFileProblem(myfile);
            if (problem) {
                Swal.fire({ icon: 'error', title: "Can't use this file", text: problem });
                return;
            }

            const formData = new FormData();
            formData.append('myFile', myfile);

            setSavingChart(true);
            try {
                const res = await axiosSecure.put(`/admin/update-sub-sub-category/${item.id}`, formData, {
                    headers: {
                        'Content-Type': 'multipart/form-data',
                    },
                });
                // console.log(res.data);
                handleCancelEdit();
                refetch();
            } catch (error) {
                console.error('Error uploading file:', error.response?.data || error.message);
                Swal.fire({
                    icon: 'error',
                    title: 'Size chart not saved',
                    text: getErrorMessage(error, 'The upload failed. Please try again.'),
                });
            } finally {
                setSavingChart(false);
            }
        } else {
            setMyFile('');
            setEditItem(item.id);
        }
    };

    const handleCancelEdit = () => {
        setEditItem(-1);
        setMyFile('');
    };

    const handleShowImage = (filename) => {
        setImageToShow(`${process.env.NEXT_PUBLIC_API}/admin/getimage/${filename}`);
        setIsShowImage(true);
    };

    const closeImageModal = () => {
        setIsShowImage(false);
        setImageToShow('');
    };

    const handleDeleteCProductType = async (id) => {
        const result = await Swal.fire({
            title: 'Are you sure?',
            text: "You won't be able to revert this!",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            confirmButtonText: 'Yes, delete it!',
        });

        if (result.isConfirmed) {
            try {
                const response = await axiosSecure.delete(`/admin/delete-product-type/${id}`);

                await Swal.fire(
                    'Deleted!',
                    'Product type has been deleted.',
                    'success'
                );

                refetch(); // Refresh the data after deletion
            } catch (error) {
                console.error('Deleting failed:', error.message);
                Swal.fire(
                    'Failed!',
                    'An error occurred while deleting.',
                    'error'
                );
            }
        }
    };

    const handleChangeProductName = (id) => {
        setEditNameItemId(id);
        const currentItem = subSubCategories.find((item) => item.id === id);
        setNameEdits((prev) => ({ ...prev, [id]: currentItem.name }));
    };

    const handleSaveProductName = async (id) => {
        try {
            const newName = nameEdits[id];

            if (!newName.trim()) {
                return Swal.fire('Validation Error', 'Product name cannot be empty.', 'warning');
            }

          // console.log('come here');
            const res = await axiosSecure.put(`/admin/update-product-type-name/${id}`, {
                name: newName,
            });

            await Swal.fire('Success!', 'Product name updated successfully.', 'success');

            setEditNameItemId(-1);
            refetch();
            refreshMenu();
        } catch (error) {
            console.error(error);
            Swal.fire('Error', 'Failed to update name.', 'error');
        }
    };

    const handleCancelNameEdit = () => {
        setEditNameItemId(-1);
    };

    const allTypes = subSubCategories || [];
    const lowerSearch = searchTerm.toLowerCase();
    const filteredTypes = allTypes.filter((item) =>
        item.name?.toLowerCase().includes(lowerSearch) ||
        item.category?.name?.toLowerCase().includes(lowerSearch) ||
        item.category?.category?.name?.toLowerCase().includes(lowerSearch)
    );

    return (
        <AdminPage title="Product types">
            <PageHeader
                title="Product types"
                description="Rename product types, update their size charts, move them to another category, choose their menu label (set up labels on the Categories page), or remove them."
                actions={
                    <Button variant="primary" icon={<FiPlus />} href="/admin/add/add-product-type">
                        Add product type
                    </Button>
                }
            />

            <TableCard
                toolbar={
                    <SearchInput
                        value={searchTerm}
                        onValueChange={setSearchTerm}
                        placeholder="Search by name or parent category..."
                    />
                }
                footer={
                    !isPending && (
                        <TableFooter>
                            {filteredTypes.length} of {allTypes.length} product types
                        </TableFooter>
                    )
                }
            >
                <Table>
                    <THead>
                        <Th className="w-16">ID</Th>
                        <Th>Name</Th>
                        <Th>Size chart</Th>
                        <Th>Category</Th>
                        <Th>Menu label</Th>
                        <Th align="right">Actions</Th>
                    </THead>
                    <TBody>
                        {isPending ? (
                            <SkeletonRows rows={6} cols={6} />
                        ) : filteredTypes.length === 0 ? (
                            <TableEmpty
                                colSpan={6}
                                icon={<FiType />}
                                title="No product types found"
                                description={searchTerm ? 'Try a different search.' : 'Add a product type to get started.'}
                            />
                        ) : (
                            filteredTypes.map((item) => (
                                <Tr key={item.id}>
                                    <Td nowrap className="tabular-nums text-gray-500">{item.id}</Td>

                                    {/* item name update / edit  */}
                                    <Td nowrap>
                                        {editNameItemId === item.id ? (
                                            <div className="flex items-center gap-1">
                                                <Input
                                                    size="sm"
                                                    autoFocus
                                                    value={nameEdits[item.id] || ''}
                                                    onChange={(e) =>
                                                        setNameEdits((prev) => ({ ...prev, [item.id]: e.target.value }))
                                                    }
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter') handleSaveProductName(item.id);
                                                        if (e.key === 'Escape') handleCancelNameEdit();
                                                    }}
                                                    aria-label="Product type name"
                                                    className="w-44"
                                                />
                                                <IconButton label="Save name" icon={<FiCheck />} variant="ghost-success" onClick={() => handleSaveProductName(item.id)} />
                                                <IconButton label="Cancel" icon={<FiX />} onClick={handleCancelNameEdit} />
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-1">
                                                <span className="font-medium text-gray-900">{item.name}</span>
                                                <IconButton label="Rename" icon={<FiEdit2 />} size="sm" onClick={() => handleChangeProductName(item.id)} />
                                            </div>
                                        )}
                                    </Td>

                                    {/* size chart  */}
                                    <Td>
                                        <div className="flex min-w-[14rem] items-center gap-3">
                                            {item.filename ? (
                                                <button
                                                    type="button"
                                                    onClick={() => handleShowImage(item.filename)}
                                                    title="View size chart"
                                                    className="shrink-0 overflow-hidden rounded-lg border border-gray-200 transition hover:border-gray-300 hover:shadow-sm"
                                                >
                                                    <img
                                                        className="h-12 w-12 bg-white object-contain"
                                                        src={`${process.env.NEXT_PUBLIC_API}/admin/getimage/${item.filename}`}
                                                        alt="Size chart"
                                                    />
                                                </button>
                                            ) : (
                                                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-dashed border-gray-300 text-gray-400">
                                                    <FiImage className="h-4 w-4" />
                                                </span>
                                            )}

                                            {editItem === item.id ? (
                                                <div className="flex min-w-0 flex-col gap-2">
                                                    <FileInput accept={IMAGE_ACCEPT} onChange={(e) => setMyFile(e.target.files[0])} />
                                                    <div className="flex gap-1.5">
                                                        <Button
                                                            size="sm"
                                                            variant="primary"
                                                            icon={<FiUpload />}
                                                            loading={savingChart}
                                                            disabled={!myfile}
                                                            onClick={() => handleEditSizeChart(item)}
                                                        >
                                                            Save
                                                        </Button>
                                                        <Button size="sm" variant="ghost" onClick={handleCancelEdit}>
                                                            Cancel
                                                        </Button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <Button size="sm" onClick={() => handleEditSizeChart(item)}>
                                                    {item.filename ? 'Replace' : 'Upload'}
                                                </Button>
                                            )}
                                        </div>
                                    </Td>

                                    {/* parent categories  */}
                                    <Td nowrap>
                                        <Select
                                            size="sm"
                                            width="w-64"
                                            value={item.category?.id ?? ''}
                                            onValueChange={(value) => handleMove(item, value)}
                                            disabled={savingMenuId === item.id || menuCategories.length === 0}
                                            aria-label={`Category of ${item.name}`}
                                        >
                                            {!item.category && <option value="">—</option>}
                                            {menuCategories.map((c) => (
                                                <option key={c.id} value={c.id}>{categoryPath(c)}</option>
                                            ))}
                                        </Select>
                                    </Td>

                                    {/* menu label (heading it is listed under) */}
                                    <Td nowrap>
                                        {(menuCategory(item.category?.id)?.labels || []).length === 0 ? (
                                            <span className="text-xs text-gray-400">
                                                No labels in {item.category?.name || 'its category'}
                                            </span>
                                        ) : (
                                            <Select
                                                size="sm"
                                                width="w-40"
                                                value={shownLabelId(item) ?? ''}
                                                onValueChange={(value) => handleLabelChange(item, value)}
                                                disabled={savingMenuId === item.id}
                                                aria-label={`Menu label for ${item.name}`}
                                            >
                                                {menuCategory(item.category.id).labels.map((l) => (
                                                    <option key={l.id} value={l.id}>
                                                        {l.name}{l.isDefault ? ' (default)' : ''}
                                                    </option>
                                                ))}
                                            </Select>
                                        )}
                                    </Td>
                                    <Td nowrap align="right">
                                        {canDelete && (
                                            <IconButton
                                                label="Delete"
                                                icon={<FiTrash2 />}
                                                variant="ghost-danger"
                                                onClick={() => handleDeleteCProductType(item.id)}
                                            />
                                        )}
                                    </Td>
                                </Tr>
                            ))
                        )}
                    </TBody>
                </Table>
            </TableCard>

            {confirmDialog}
            {/* Image Modal */}
            <Modal open={isShowImage} onClose={closeImageModal} title="Size chart" size="xl">
                <img src={imageToShow} alt="Size chart" className="mx-auto max-h-[70vh] w-auto rounded-lg object-contain" />
            </Modal>
        </AdminPage>
    );
};

export default ProductType;
