import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { useRouter } from 'next/router';
import {
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiEye,
  FiInbox,
  FiRotateCcw,
  FiX,
  FiXCircle,
} from 'react-icons/fi';
import { useQueryClient } from '@tanstack/react-query';
import useAxiosSecure from '../../../Hooks/useAxiosSecure';
import useRequests from '../../../Hooks/useRequests';
import { refreshAdminBadges } from '../../../Hooks/useAdminBadgeCounts';
import { useAdminAccess } from '../../../Contexts/AdminAccessContext';
import { P } from '../../../utils/adminAccess';
import {
  AdminPage,
  Badge,
  Button,
  IconButton,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  SkeletonRows,
  StatCard,
  StatGrid,
  TBody,
  THead,
  Table,
  TableCard,
  TableEmpty,
  Td,
  Textarea,
  Field,
  Th,
  Tr,
} from '../../../components/Admin';

// The name on the order first: guests have no account name, so going by the
// account alone showed "—" for them (and crashed with no account at all).
const customerName = (request) =>
  request?.cart?.history?.fullName || request?.cart?.customer?.name || '';

// pending -> approved (items taken off, stock back) or rejected (nothing
// changes on the order). Decided by the backend; both are final.
const statusOf = (request) =>
  request?.isApproved ? 'approved' : request?.rejectedAt ? 'rejected' : 'pending';

const STATUS_BADGE = {
  pending: { tone: 'warning', label: 'Pending' },
  approved: { tone: 'success', label: 'Approved' },
  rejected: { tone: 'danger', label: 'Rejected' },
};

const NOTE_MAX = 500;

const serverMessage = (error, fallback) => {
  const m = error?.response?.data?.message;
  return typeof m === 'string' ? m : Array.isArray(m) ? m.join(' ') : fallback;
};

const ShowRequests = () => {
  const [requests, refetch, isPending] = useRequests();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [approving, setApproving] = useState(false);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectNote, setRejectNote] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const { can } = useAdminAccess();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'ascending' });
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const router = useRouter();

  // Filter and sort requests
  const term = searchTerm.toLowerCase();
  const filteredRequests = requests.filter(request => {
    const matchesSearch =
      customerName(request).toLowerCase().includes(term) ||
      (request.cart?.ProductName || '').toLowerCase().includes(term) ||
      (request.reason || '').toLowerCase().includes(term) ||
      (request.rejectNote || '').toLowerCase().includes(term) ||
      String(request.id).includes(searchTerm);

    const matchesStatus =
      statusFilter === 'all' || statusOf(request) === statusFilter;

    return matchesSearch && matchesStatus;
  });

  // Sort requests
  const sortedRequests = React.useMemo(() => {
    let sortableItems = [...filteredRequests];
    if (sortConfig.key !== null) {
      sortableItems.sort((a, b) => {
        // Handle nested properties
        const getValue = (obj, key) => {
          if (key === 'customerName') return customerName(obj).toLowerCase();
          if (key.includes('.')) {
            return key.split('.').reduce((o, i) => o?.[i], obj);
          }
          return obj[key];
        };

        const aValue = getValue(a, sortConfig.key);
        const bValue = getValue(b, sortConfig.key);

        if (aValue < bValue) {
          return sortConfig.direction === 'ascending' ? -1 : 1;
        }
        if (aValue > bValue) {
          return sortConfig.direction === 'ascending' ? 1 : -1;
        }
        return 0;
      });
    }
    return sortableItems;
  }, [filteredRequests, sortConfig]);

  // Pagination
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = sortedRequests.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(sortedRequests.length / itemsPerPage);

  const pendingCount = requests.filter(r => statusOf(r) === 'pending').length;
  const approvedCount = requests.filter(r => statusOf(r) === 'approved').length;
  const rejectedCount = requests.filter(r => statusOf(r) === 'rejected').length;

  const handleSort = (key) => {
    let direction = 'ascending';
    if (sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  const handleApproveClick = (request) => {
    setSelectedRequest(request);
    setIsModalOpen(true);
  };

  const confirmApproval = async () => {
    setApproving(true);
    try {
      const response = await axiosSecure.patch(
        '/admin/approve-request',
        { id: parseInt(selectedRequest.id) },
      );

      if (response.data.isApproved) {
        const { amountRemoved, totalUpdated, deliveryFeeDropped } = response.data;
        const lowered =
          totalUpdated && amountRemoved > 0
            ? ` Order total lowered by ৳${Number(amountRemoved).toLocaleString()}${
                deliveryFeeDropped ? ', delivery fee dropped' : ''
              }.`
            : '';
        toast.success(`Request approved.${lowered}`, {
          duration: 4000,
          position: 'top-right',
          style: {
            background: '#10B981',
            color: '#fff',
          }
        });
        if (totalUpdated === false) {
          // An order line from before this was tracked, already changed by
          // the old approval code: its total can't be worked out safely.
          toast(
            'Items taken off and put back in stock, but this older order\'s total could not be recalculated. Check it by hand.',
            { duration: 8000, position: 'top-right', icon: '⚠️' },
          );
        }
        refetch();
        refreshAdminBadges(queryClient);
      } else {
        toast.error("Failed to approve request.", {
          position: 'top-right',
          style: {
            background: '#EF4444',
            color: '#fff',
          }
        });
      }
    } catch (error) {
      console.error("Error approving request:", error);
      // e.g. 409 "This order is already cancelled or returned..."
      const serverMessage = error?.response?.data?.message;
      toast.error(
        typeof serverMessage === 'string'
          ? serverMessage
          : "An error occurred. Please try again.",
        {
        position: 'top-right',
        style: {
          background: '#EF4444',
          color: '#fff',
        }
      });
    } finally {
      setApproving(false);
      setIsModalOpen(false);
    }
  };

  const openReject = (request) => {
    setRejectTarget(request);
    setRejectNote('');
  };

  const closeReject = () => {
    if (rejecting) return;
    setRejectTarget(null);
  };

  const confirmReject = async () => {
    setRejecting(true);
    try {
      await axiosSecure.patch('/admin/reject-request', {
        id: Number(rejectTarget.id),
        note: rejectNote.trim(),
      });
      toast.success('Request rejected. Nothing on the order was changed.', {
        position: 'top-right',
      });
      setRejectTarget(null);
    } catch (error) {
      // e.g. 409 "This request is already approved..."
      toast.error(serverMessage(error, 'Could not reject the request. Please try again.'), {
        position: 'top-right',
        duration: 6000,
      });
    } finally {
      setRejecting(false);
      // Refresh either way: on a 409 the list was out of date.
      refetch();
      refreshAdminBadges(queryClient);
    }
  };

  const handleDetails = (req) => {
    router.push(`/admin/show/show-order-details/${req.cart.history.id}`);
  };

  const sortableTh = (key, label, align) => (
    <Th
      sortable
      align={align}
      active={sortConfig.key === key}
      direction={sortConfig.direction}
      onSort={() => handleSort(key)}
    >
      {label}
    </Th>
  );

  return (
    <AdminPage title="Cancel & return requests">
      <PageHeader
        title="Cancel & return requests"
        description="Review cancellation and return requests from customers, then approve or reject them."
      />

      <StatGrid cols={4}>
        <StatCard
          label="Total requests"
          value={requests.length.toLocaleString()}
          icon={<FiRotateCcw />}
        />
        <StatCard
          label="Pending"
          value={pendingCount.toLocaleString()}
          icon={<FiClock />}
          tone="warning"
        />
        <StatCard
          label="Approved"
          value={approvedCount.toLocaleString()}
          icon={<FiCheckCircle />}
          tone="success"
        />
        <StatCard
          label="Rejected"
          value={rejectedCount.toLocaleString()}
          icon={<FiXCircle />}
          tone="danger"
        />
      </StatGrid>

      <TableCard
        toolbar={
          <>
            <SearchInput
              value={searchTerm}
              onValueChange={(value) => {
                setSearchTerm(value);
                setCurrentPage(1);
              }}
              placeholder="Search by customer, product, reason or ID..."
            />
            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value);
                setCurrentPage(1);
              }}
              width="w-full sm:w-40"
              aria-label="Status"
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </Select>
          </>
        }
        footer={
          <Pagination
            page={currentPage}
            totalPages={totalPages}
            totalItems={sortedRequests.length}
            pageSize={itemsPerPage}
            onPageChange={setCurrentPage}
            pageSizeOptions={[5, 10, 25, 50]}
            onPageSizeChange={(size) => {
              setItemsPerPage(size);
              setCurrentPage(1);
            }}
            itemLabel="requests"
          />
        }
      >
        <Table>
          <THead>
            {sortableTh('id', 'ID')}
            {sortableTh('customerName', 'Customer')}
            {sortableTh('cart.ProductName', 'Product')}
            {sortableTh('quantity', 'Qty', 'right')}
            <Th>Status</Th>
            <Th>Reason</Th>
            <Th align="right">Actions</Th>
          </THead>
          <TBody>
            {isPending ? (
              <SkeletonRows rows={6} cols={7} />
            ) : currentItems.length === 0 ? (
              <TableEmpty
                colSpan={7}
                icon={<FiInbox />}
                title="No requests found"
                description="Try adjusting your search or filter criteria."
              />
            ) : (
              currentItems.map((request) => (
                <Tr key={request.id}>
                  <Td nowrap className="font-semibold text-gray-900">
                    #{request.id}
                  </Td>
                  <Td nowrap className="font-medium text-gray-900">
                    {customerName(request) || '—'}
                  </Td>
                  <Td>
                    <p className="max-w-xs truncate" title={request.cart.ProductName}>
                      {request.cart.ProductName}
                    </p>
                  </Td>
                  <Td nowrap align="right" className="tabular-nums">
                    {request.quantity}
                  </Td>
                  <Td nowrap>
                    <Badge tone={STATUS_BADGE[statusOf(request)].tone} dot>
                      {STATUS_BADGE[statusOf(request)].label}
                    </Badge>
                    {request.isApproved && request.amountRemoved > 0 && (
                      <span className="ml-2 text-xs tabular-nums text-gray-500">
                        −৳{Number(request.amountRemoved).toLocaleString()}
                      </span>
                    )}
                  </Td>
                  <Td>
                    <p className="max-w-xs truncate text-gray-600" title={request.reason}>
                      {request.reason}
                    </p>
                    {request.rejectNote && (
                      <p
                        className="max-w-xs truncate text-xs text-red-600"
                        title={request.rejectNote}
                      >
                        Rejected: {request.rejectNote}
                      </p>
                    )}
                  </Td>
                  <Td nowrap align="right">
                    <div className="flex items-center justify-end gap-1">
                      {statusOf(request) === 'pending' && can(P.RETURNS_PROCESS) && (
                        <>
                          <Button
                            size="sm"
                            icon={<FiCheck />}
                            onClick={() => handleApproveClick(request)}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost-danger"
                            icon={<FiX />}
                            onClick={() => openReject(request)}
                          >
                            Reject
                          </Button>
                        </>
                      )}
                      {can(P.ORDERS_VIEW) && (
                        <IconButton
                          label="View order"
                          icon={<FiEye />}
                          onClick={() => handleDetails(request)}
                        />
                      )}
                    </div>
                  </Td>
                </Tr>
              ))
            )}
          </TBody>
        </Table>
      </TableCard>

      {/* Confirmation Modal */}
      <Modal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        icon={<FiCheckCircle />}
        tone="success"
        title="Approve this request?"
        description="The requested items are taken off the order, the order total goes down to match, and the items go back in stock. If nothing is left and the order hasn't shipped, the delivery fee is dropped too. This can't be undone."
        footer={
          <>
            <Button onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button variant="success" loading={approving} onClick={confirmApproval}>
              Approve request
            </Button>
          </>
        }
      >
        {selectedRequest && (
          <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 rounded-lg bg-gray-50 p-4 text-sm">
            <dt className="text-gray-500">Request</dt>
            <dd className="font-medium text-gray-900">#{selectedRequest.id}</dd>
            <dt className="text-gray-500">Customer</dt>
            <dd className="font-medium text-gray-900">
              {customerName(selectedRequest) || '—'}
            </dd>
            <dt className="text-gray-500">Product</dt>
            <dd className="font-medium text-gray-900">
              {selectedRequest.cart.ProductName}
            </dd>
          </dl>
        )}
      </Modal>

      {/* Reject Modal */}
      <Modal
        open={!!rejectTarget}
        onClose={closeReject}
        icon={<FiXCircle />}
        tone="danger"
        title="Reject this request?"
        description="Nothing on the order changes: the items, the total and the stock stay as they are. A rejected request can't be approved later; the customer can send a new request."
        footer={
          <>
            <Button onClick={closeReject} disabled={rejecting}>
              Cancel
            </Button>
            <Button variant="danger" loading={rejecting} onClick={confirmReject}>
              Reject request
            </Button>
          </>
        }
      >
        {rejectTarget && (
          <div className="space-y-4">
            <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 rounded-lg bg-gray-50 p-4 text-sm">
              <dt className="text-gray-500">Request</dt>
              <dd className="font-medium text-gray-900">#{rejectTarget.id}</dd>
              <dt className="text-gray-500">Customer</dt>
              <dd className="font-medium text-gray-900">
                {customerName(rejectTarget) || '—'}
              </dd>
              <dt className="text-gray-500">Product</dt>
              <dd className="font-medium text-gray-900">
                {rejectTarget.cart?.ProductName} × {rejectTarget.quantity}
              </dd>
              {rejectTarget.reason && (
                <>
                  <dt className="text-gray-500">Reason</dt>
                  <dd className="text-gray-700">{rejectTarget.reason}</dd>
                </>
              )}
            </dl>
            <Field
              label="Why it's rejected"
              htmlFor="reject-note"
              optional
              hint={`For your team, shown on this page. ${rejectNote.length}/${NOTE_MAX}`}
            >
              <Textarea
                id="reject-note"
                rows={3}
                maxLength={NOTE_MAX}
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="e.g. Duplicate of request #33"
              />
            </Field>
          </div>
        )}
      </Modal>
    </AdminPage>
  );
};

export default ShowRequests;
