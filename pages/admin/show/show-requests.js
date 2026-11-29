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
  Th,
  Tr,
} from '../../../components/Admin';

// The name on the order first: guests have no account name, so going by the
// account alone showed "—" for them (and crashed with no account at all).
const customerName = (request) =>
  request?.cart?.history?.fullName || request?.cart?.customer?.name || '';

const ShowRequests = () => {
  const [requests, refetch, isPending] = useRequests();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [approving, setApproving] = useState(false);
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
      String(request.id).includes(searchTerm);

    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'approved' && request.isApproved) ||
      (statusFilter === 'pending' && !request.isApproved);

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

  const pendingCount = requests.filter(r => !r.isApproved).length;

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
        description="Review and approve cancellation and return requests from customers."
      />

      <StatGrid cols={3}>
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
          value={(requests.length - pendingCount).toLocaleString()}
          icon={<FiCheckCircle />}
          tone="success"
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
                    <Badge tone={request.isApproved ? 'success' : 'warning'} dot>
                      {request.isApproved ? 'Approved' : 'Pending'}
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
                  </Td>
                  <Td nowrap align="right">
                    <div className="flex items-center justify-end gap-1">
                      {!request.isApproved && can(P.RETURNS_PROCESS) && (
                        <Button
                          size="sm"
                          icon={<FiCheck />}
                          onClick={() => handleApproveClick(request)}
                        >
                          Approve
                        </Button>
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
    </AdminPage>
  );
};

export default ShowRequests;
