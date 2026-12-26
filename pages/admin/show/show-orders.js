import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import {
  FiBarChart2,
  FiCheck,
  FiClock,
  FiColumns,
  FiCopy,
  FiDownload,
  FiFileText,
  FiGrid,
  FiLayers,
  FiMessageSquare,
  FiPackage,
  FiTrendingUp,
  FiTruck,
  FiX,
} from 'react-icons/fi';
import { AuthContext } from '../../../Contexts/Auth/AuthProvider';
import useAxiosSecure from '../../../Hooks/useAxiosSecure';
import useGroupOrders from '../../../Hooks/useGroupOrders';
import usePathaoRatings, {
  PATHAO_RATINGS_KEY,
} from '../../../Hooks/usePathaoRatings';
import useAdminBadgeCounts, {
  refreshAdminBadges,
} from '../../../Hooks/useAdminBadgeCounts';
import toast from 'react-hot-toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getOrderStatus } from '../../../utils/orderStatus';
import { getPathaoRating } from '../../../utils/pathaoRating';
import { fetchRegionsData } from '../../../utils/regions';
import { isBuildPhase } from '../../../utils/staticFetch';
import CustomizationRequestsPanel from '../../../components/Show/CustomizationRequestsPanel';
import { useAdminAccess } from '../../../Contexts/AdminAccessContext';
import { P } from '../../../utils/adminAccess';
import {
  AdminPage,
  Badge,
  Button,
  CheckToggle,
  CheckboxField,
  Dropdown,
  DropdownCheckbox,
  DropdownItem,
  DropdownLabel,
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
  Tabs,
  Td,
  Th,
  ToolbarSpacer,
  Tr,
  cx,
} from '../../../components/Admin';

const PAGE_SIZE = 50;

// Display order of the table columns; also drives the "Columns" menu.
const COLUMNS = [
  { key: 'id', label: 'Order' },
  { key: 'customer', label: 'Customer' },
  { key: 'phone', label: 'Phone' },
  { key: 'pathao', label: 'Pathao rating' },
  { key: 'products', label: 'Products' },
  { key: 'price', label: 'Total' },
  { key: 'payment', label: 'Payment' },
  { key: 'date', label: 'Date' },
  { key: 'status', label: 'Status' },
  { key: 'notes', label: 'Notes' },
  { key: 'actions', label: 'Actions' },
];

const SORTABLE_COLUMNS = new Set([
  'id',
  'customer',
  'phone',
  'price',
  'payment',
  'date',
  'status',
]);

// The backend filters on the exact deliveryStatus.name, so the options come
// from its own status list (GET /admin/get-all-delivery-status). This list is
// only a fallback while that loads or if it fails.
const FALLBACK_STATUS_NAMES = [
  'Pending',
  'Order Received',
  'Processing',
  'Ready to Ship',
  'Dropped Off',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

const toStatusOptions = (names) => [
  { value: 'all', label: 'All statuses' },
  ...names.map((name) => ({ value: name, label: name })),
];

const getOrderTotal = (group) =>
  group.orders.reduce((acc, order) => acc + (order.totalPrice || 0), 0) +
  (group.history?.deliveryFee || 0);

const getCustomerName = (group) =>
  group.customer?.name || group.history?.fullName;

const formatDate = (value) =>
  new Date(value).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

// Spreadsheets read a bare "3/4" as a date, hence "of"
const getPathaoExport = (saved) => {
  if (!saved) return 'Not checked';
  const { label, counts } = getPathaoRating(saved);
  return counts ? `${label} (${counts.replace('/', ' of ')})` : label;
};

const NOTE_POPOVER_WIDTH = 288;

// Checkout seeds adminNote with 'Order created.' (plus the customer's own note,
// capped at 250 chars — see the checkout code in admin.service.ts). That text says
// nothing new, so only a note staff actually wrote highlights the icon.
const DEFAULT_ADMIN_NOTE = 'Order created.';
const isDefaultAdminNote = (adminNote, customerNote) => {
  const note = adminNote?.trim();
  if (!note || note === DEFAULT_ADMIN_NOTE) return true;
  const customer = typeof customerNote === 'string' ? customerNote.trim() : '';
  return (
    Boolean(customer) &&
    note ===
      `${DEFAULT_ADMIN_NOTE} Customer note: ${customer}`.slice(0, 250).trim()
  );
};

const getNotePosition = (button) => {
  const rect = button.getBoundingClientRect();
  const left = Math.max(
    16,
    Math.min(rect.left, window.innerWidth - NOTE_POPOVER_WIDTH - 16),
  );
  // Open upwards when there isn't room below the button.
  return rect.bottom + 240 > window.innerHeight
    ? { bottom: window.innerHeight - rect.top + 8, left }
    : { top: rect.bottom + 8, left };
};

const PAGE_TABS = [
  { value: 'orders', label: 'Orders', icon: <FiPackage /> },
  { value: 'custom', label: 'Customization requests', icon: <FiLayers /> },
];

const OrdersPanel = ({ data, tabs, active }) => {
  const { loading } = useContext(AuthContext);
  const router = useRouter();
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const { can } = useAdminAccess();
  const canShip = can(P.ORDERS_COURIER);
  const canEdit = can(P.ORDERS_EDIT);
  const addressOptions = data?.module || [];

  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [addressFilter, setAddressFilter] = useState('all');

  const { data: deliveryStatuses } = useQuery({
    queryKey: ['deliveryStatuses'],
    queryFn: async () => (await axiosSecure.get('/admin/get-all-delivery-status')).data,
    enabled: !loading,
    staleTime: 10 * 60 * 1000,
  });
  const statusOptions = useMemo(() => {
    const names = Array.isArray(deliveryStatuses) && deliveryStatuses.length
      ? [...deliveryStatuses]
          .sort((a, b) => (a.id ?? 0) - (b.id ?? 0))
          .map((status) => status.name)
          .filter(Boolean)
      : FALLBACK_STATUS_NAMES;
    return toStatusOptions(names);
  }, [deliveryStatuses]);
  const [hideCancelled, setHideCancelled] = useState(false);
  const [page, setPage] = useState(1);

  const [deliveryHistory, setDeliveryHistory] = useState(null);
  const [historyLoadId, setHistoryLoadId] = useState(null);
  const [checkingId, setCheckingId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [columnConfig, setColumnConfig] = useState({
    id: true,
    customer: true,
    phone: true,
    pathao: true,
    price: true,
    products: true,
    payment: true,
    date: true,
    status: true,
    notes: true,
    actions: true,
  });

  // Admin notes are written on the order details page; this list only shows
  // them. Only one note popover is open at a time, tracked by order id.
  const [openNoteId, setOpenNoteId] = useState(null);
  const [notePosition, setNotePosition] = useState({ top: 0, left: 0 });
  const noteButtonRefs = useRef({});
  const notePopoverRef = useRef(null);
  const tableScrollRef = useRef(null);

  // The note popover is position: fixed, so it would stay on screen after
  // switching to the other tab unless it is closed here.
  useEffect(() => {
    if (!active) setOpenNoteId(null);
  }, [active]);

  useEffect(() => {
    if (openNoteId === null) return;

    const scrollContainer = tableScrollRef.current;

    const updatePosition = () => {
      const button = noteButtonRefs.current[openNoteId];
      if (!button) return;

      const rect = button.getBoundingClientRect();
      const containerRect = scrollContainer?.getBoundingClientRect();

      // button ta table-er visible area-r baire chole gele, popup bondho kore dao
      if (
        containerRect &&
        (rect.left < containerRect.left || rect.right > containerRect.right)
      ) {
        setOpenNoteId(null);
        return;
      }

      setNotePosition(getNotePosition(button));
    };

    const handlePointerDown = (event) => {
      const button = noteButtonRefs.current[openNoteId];
      if (
        notePopoverRef.current?.contains(event.target) ||
        button?.contains(event.target)
      ) {
        return;
      }
      setOpenNoteId(null);
    };

    const handleKey = (event) => event.key === 'Escape' && setOpenNoteId(null);

    scrollContainer?.addEventListener('scroll', updatePosition);
    window.addEventListener('scroll', updatePosition);
    window.addEventListener('resize', updatePosition);
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);

    return () => {
      scrollContainer?.removeEventListener('scroll', updatePosition);
      window.removeEventListener('scroll', updatePosition);
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [openNoteId]);

  // Debounce the search box so every keystroke doesn't fire a request —
  // search/filter/status now run server-side against the full dataset,
  // not just the rows on the current page.
  useEffect(() => {
    const timeout = setTimeout(() => setSearchTerm(searchInput), 400);
    return () => clearTimeout(timeout);
  }, [searchInput]);

  // Any filter change should land the admin back on page 1 — staying on
  // page 3 of a now-different result set is confusing.
  useEffect(() => {
    setPage(1);
  }, [searchTerm, statusFilter, addressFilter, hideCancelled]);

  const {
    sortedGroupedOrdersArray,
    total,
    totalPages,
    totalRevenue,
    avgOrderValue,
    refetch,
    isPending,
  } = useGroupOrders(page, PAGE_SIZE, true, false, {
    search: searchTerm,
    status: statusFilter,
    region: addressFilter,
    hideCancelled,
  });

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  // Sorting only reorders the rows on the current page.
  const sortedOrders = useMemo(() => {
    const sortableOrders = [...(sortedGroupedOrdersArray || [])];

    if (sortConfig.key) {
      sortableOrders.sort((a, b) => {
        let aValue;
        let bValue;

        switch (sortConfig.key) {
          case 'id':
            aValue = a.history.id;
            bValue = b.history.id;
            break;
          case 'customer':
            aValue = (getCustomerName(a) || '').toLowerCase();
            bValue = (getCustomerName(b) || '').toLowerCase();
            break;
          case 'phone':
            aValue = a.history?.phone_no || '';
            bValue = b.history?.phone_no || '';
            break;
          case 'price':
            aValue = getOrderTotal(a);
            bValue = getOrderTotal(b);
            break;
          case 'date':
            aValue = new Date(a.history?.BuyingDate).getTime();
            bValue = new Date(b.history?.BuyingDate).getTime();
            break;
          case 'status':
            aValue = (a.history?.deliveryStatus?.name || '').toLowerCase();
            bValue = (b.history?.deliveryStatus?.name || '').toLowerCase();
            break;
          case 'payment':
            aValue = (a.history?.paymentMethod?.name || '').toLowerCase();
            bValue = (b.history?.paymentMethod?.name || '').toLowerCase();
            break;
          default:
            return 0;
        }

        if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return sortableOrders;
  }, [sortedGroupedOrdersArray, sortConfig]);

  const { ratings: pathaoRatings, isLoaded: ratingsLoaded } = usePathaoRatings(
    sortedOrders.map((group) => group.history.id),
    !loading && columnConfig.pathao,
  );

  const visibleColumns = COLUMNS.filter((column) => columnConfig[column.key]);

  const toggleColumn = (key) =>
    setColumnConfig((prev) => ({ ...prev, [key]: !prev[key] }));

  const handleCheck = async (history) => {
    setCheckingId(history.id);
    try {
      await axiosSecure.patch(
        `admin/update-history/${history.trackingToken}`,
        {
          isChecked: !history.isChecked,
          checkedDate: new Date().toISOString(),
        },
      );
      refreshAdminBadges(queryClient);
      await refetch();
    } catch (error) {
      console.error('Error updating checked state:', error);
    } finally {
      setCheckingId(null);
    }
  };

  const handleExport = (type) => {
    if (!sortedOrders.length) return;

    const exportData = sortedOrders.map((order) => ({
      'Order ID': order.history.id,

      ...(columnConfig.customer && {
        Customer: getCustomerName(order),
      }),

      ...(columnConfig.phone && {
        Phone: String(order.history?.phone_no || ''),
      }),

      ...(columnConfig.pathao && {
        'Pathao rating': getPathaoExport(pathaoRatings[order.history.id]),
      }),

      ...(columnConfig.products && {
        Products: order.orders
          .map((o) => o.product?.name || 'Unavailable product')
          .join(', '),
      }),

      ...(columnConfig.price && {
        Total: getOrderTotal(order),
      }),

      ...(columnConfig.payment && {
        Payment: order.history?.paymentMethod?.name || 'N/A',
      }),

      ...(columnConfig.date && {
        Date: new Date(order.history?.BuyingDate).toLocaleDateString(),
      }),

      ...(columnConfig.status && {
        Status: getOrderStatus(order.history).label,
      }),

      ...(columnConfig.notes && {
        Notes: order.history?.adminNote || '',
      }),
    }));

    if (type === 'csv') {
      exportToCSV(exportData);
    } else {
      exportToExcel(exportData);
    }
  };

  const exportToCSV = (rows) => {
    const headers = Object.keys(rows[0]).join(',');
    const lines = rows.map((obj) =>
      Object.values(obj)
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = [headers, ...lines].join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orders_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const exportToExcel = (rows, filename = 'orders.xlsx') => {
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Orders');
    const excelBuffer = XLSX.write(workbook, {
      bookType: 'xlsx',
      type: 'array',
    });
    const blob = new Blob([excelBuffer], { type: 'application/octet-stream' });
    saveAs(blob, filename);
  };

  const handlePathaoCourier = (group) => {
    localStorage.setItem('pathaoHistory', JSON.stringify(group));
    router.push('/admin/add/add-pathao-order');
  };

  // Asks Pathao now. The backend saves the answer, which then fills the
  // rating column for every order with this number.
  const showCustomerHistory = async (group, { openWindow = true } = {}) => {
    const phone = group.history?.phone_no;
    if (!phone) return;
    try {
      setHistoryLoadId(group.history.id);
      const res = await axiosSecure.post('/admin/customer-delivery-history', {
        phone,
      });
      queryClient.invalidateQueries({ queryKey: [PATHAO_RATINGS_KEY] });
      if (openWindow) {
        setDeliveryHistory({
          ...res.data,
          phone,
          name: getCustomerName(group),
        });
      }
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          'Could not load the delivery history. Try again.',
        { id: 'delivery-history' },
      );
    } finally {
      setHistoryLoadId(null);
    }
  };

  const copyPhone = async (orderId, phone) => {
    try {
      await navigator.clipboard.writeText(String(phone));
      setCopiedId(orderId);
      setTimeout(
        () => setCopiedId((current) => (current === orderId ? null : current)),
        1500,
      );
    } catch (error) {
      console.error('Could not copy phone number:', error);
    }
  };

  const handleItemClick = (id) => {
    router.push(`show-order-details/${id}`);
  };

  const renderCell = (key, group, status) => {
    const { history } = group;

    switch (key) {
      case 'id':
        return (
          <Td key={key} nowrap>
            <div className="flex items-center gap-2">
              <span
                className={cx(
                  'h-2 w-2 shrink-0 rounded-full',
                  history.isChecked ? 'bg-transparent' : 'bg-sky-500',
                )}
                title={history.isChecked ? undefined : 'Not checked yet'}
              />
              <span className="font-semibold text-gray-900">
                #{history.id}
              </span>
              {history?.notes && (
                <FiFileText
                  className="h-3.5 w-3.5 text-gray-400"
                  title={`Customer note: ${history.notes}`}
                />
              )}
            </div>
          </Td>
        );

      case 'customer':
        return (
          <Td key={key} nowrap>
            <span className="font-medium text-gray-900">
              {getCustomerName(group) || '—'}
            </span>
          </Td>
        );

      case 'phone':
        return (
          <Td key={key} nowrap onClick={(e) => e.stopPropagation()}>
            {history?.phone_no ? (
              <div className="flex items-center gap-1">
                <span className="select-all tabular-nums text-gray-700">
                  {history.phone_no}
                </span>
                <IconButton
                  size="sm"
                  label={copiedId === history.id ? 'Copied' : 'Copy phone'}
                  icon={
                    copiedId === history.id ? (
                      <FiCheck className="text-emerald-600" />
                    ) : (
                      <FiCopy />
                    )
                  }
                  onClick={() => copyPhone(history.id, history.phone_no)}
                  className="text-gray-400"
                />
              </div>
            ) : (
              <span className="text-gray-400">—</span>
            )}
          </Td>
        );

      case 'pathao': {
        const saved = pathaoRatings[history.id];
        if (saved) {
          const { label, tone, counts } = getPathaoRating(saved);
          return (
            <Td key={key} nowrap>
              <span
                className="flex items-center gap-1.5"
                title={`${
                  counts ? `${counts} deliveries successful. ` : ''
                }Checked ${formatDate(saved.checkedAt)}. A number is asked again after 24 hours.`}
              >
                <Badge tone={tone}>{label}</Badge>
                {counts && (
                  <span className="text-xs tabular-nums text-gray-500">
                    {counts}
                  </span>
                )}
              </span>
            </Td>
          );
        }
        return (
          <Td key={key} nowrap onClick={(e) => e.stopPropagation()}>
            {ratingsLoaded && history?.phone_no ? (
              <Button
                size="sm"
                loading={historyLoadId === history.id}
                onClick={() => showCustomerHistory(group, { openWindow: false })}
                title="Get this number's rating from Pathao"
              >
                Check
              </Button>
            ) : (
              <span className="text-gray-400">—</span>
            )}
          </Td>
        );
      }

      case 'products':
        return (
          <Td key={key} className="min-w-[14rem] max-w-sm">
            <div className="flex flex-wrap gap-1">
              {group.orders.map((order, idx) => {
                // colour and size tell two lines of one product apart
                const detail = [order.colorName, order.size]
                  .filter(Boolean)
                  .join(' ');
                const name =
                  (order.product?.name || 'Unavailable product') +
                  (detail ? ` · ${detail}` : '');
                return (
                  <Link
                    key={idx}
                    href={`/products/details/${order.product?.productId}`}
                    onClick={(e) => e.stopPropagation()}
                    title={name}
                    className="max-w-[14rem] truncate rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-200 hover:text-gray-900"
                  >
                    {name}
                  </Link>
                );
              })}
            </div>
          </Td>
        );

      case 'price':
        return (
          <Td
            key={key}
            nowrap
            align="right"
            className="font-medium tabular-nums text-gray-900"
          >
            ৳{getOrderTotal(group).toLocaleString('en-BD')}
          </Td>
        );

      case 'payment':
        return (
          <Td key={key} nowrap>
            <Badge>{history?.paymentMethod?.name || 'N/A'}</Badge>
          </Td>
        );

      case 'date':
        return (
          <Td key={key} nowrap className="text-gray-600">
            {formatDate(history?.BuyingDate)}
          </Td>
        );

      case 'status':
        return (
          <Td key={key} nowrap>
            <div className="flex items-center gap-1.5">
              <Badge tone={status.tone} dot>
                {status.label}
              </Badge>
              {history?.courierInfo && (
                <FiTruck
                  className="h-3.5 w-3.5 text-gray-400"
                  title="Handed to courier"
                />
              )}
            </div>
          </Td>
        );

      case 'notes': {
        const hasNote = Boolean(history?.adminNote?.trim());
        const hasStaffNote =
          hasNote && !isDefaultAdminNote(history.adminNote, history.notes);
        const isOpen = openNoteId === history.id;
        return (
          <Td key={key} nowrap onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              ref={(el) => (noteButtonRefs.current[history.id] = el)}
              onClick={(e) => {
                if (!isOpen) setNotePosition(getNotePosition(e.currentTarget));
                setOpenNoteId(isOpen ? null : history.id);
              }}
              aria-label={
                hasStaffNote ? 'View staff note' : hasNote ? 'View note' : 'No note'
              }
              aria-expanded={isOpen}
              title={
                hasStaffNote
                  ? 'Staff note added'
                  : hasNote
                    ? 'Default note only'
                    : 'No note'
              }
              className={cx(
                'inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors [&_svg]:h-4 [&_svg]:w-4',
                hasStaffNote
                  ? 'border-amber-300 bg-amber-100 text-amber-700 hover:bg-amber-200'
                  : 'border-transparent text-gray-300 hover:bg-gray-100 hover:text-gray-500',
                isOpen && 'ring-2 ring-gray-900/10',
              )}
            >
              <FiMessageSquare />
            </button>
          </Td>
        );
      }

      case 'actions':
        return (
          <Td key={key} nowrap onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                icon={<FiClock />}
                loading={historyLoadId === history.id}
                disabled={!history?.phone_no}
                onClick={() => showCustomerHistory(group)}
                title="Pathao delivery history for this phone number"
              >
                History
              </Button>
              {canShip && (
                <Button
                  size="sm"
                  variant="primary"
                  icon={<FiTruck />}
                  onClick={() => handlePathaoCourier(group)}
                >
                  Ship
                </Button>
              )}
              {canEdit ? (
                <CheckToggle
                  checked={history.isChecked}
                  loading={checkingId === history.id}
                  onClick={() => handleCheck(history)}
                />
              ) : (
                <Badge tone={history.isChecked ? 'success' : 'neutral'}>
                  {history.isChecked ? 'Checked' : 'Not checked'}
                </Badge>
              )}
            </div>
          </Td>
        );

      default:
        return null;
    }
  };

  const isLoading = loading || isPending;
  const openNoteGroup =
    openNoteId !== null &&
    sortedOrders.find((group) => group.history.id === openNoteId);
  const openNoteText = openNoteGroup?.history?.adminNote;
  const successRatio = Number(deliveryHistory?.successRatio) || 0;

  return (
    <>
      <PageHeader
        title="Orders"
        description="Review, check and ship customer orders."
        actions={
          <Dropdown
            label="Export"
            icon={<FiDownload />}
            disabled={!sortedOrders.length}
          >
            <DropdownLabel>Current page</DropdownLabel>
            <DropdownItem
              icon={<FiFileText />}
              onClick={() => handleExport('csv')}
            >
              Export as CSV
            </DropdownItem>
            <DropdownItem icon={<FiGrid />} onClick={() => handleExport('excel')}>
              Export as Excel
            </DropdownItem>
          </Dropdown>
        }
      />

      {tabs}

      <StatGrid cols={3}>
        <StatCard
          label="Total orders"
          value={(total || 0).toLocaleString()}
          icon={<FiPackage />}
        />
        <StatCard
          label="Total revenue"
          value={`৳${Math.round(totalRevenue || 0).toLocaleString()}`}
          icon={<FiBarChart2 />}
          tone="success"
        />
        <StatCard
          label="Avg. order value"
          value={`৳${Math.round(avgOrderValue || 0).toLocaleString()}`}
          icon={<FiTrendingUp />}
          tone="info"
        />
      </StatGrid>

      <TableCard
        scrollRef={tableScrollRef}
        toolbar={
          <>
            <SearchInput
              value={searchInput}
              onValueChange={setSearchInput}
              placeholder="Search by customer, phone or product..."
            />
            <Select
              value={addressFilter}
              onValueChange={setAddressFilter}
              aria-label="Region"
            >
              <option value="all">All regions</option>
              {addressOptions.map((option) => (
                <option key={option.id} value={option.name}>
                  {option.displayName}
                </option>
              ))}
            </Select>
            <Select
              value={statusFilter}
              onValueChange={setStatusFilter}
              aria-label="Status"
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <CheckboxField
              label="Hide cancelled"
              checked={hideCancelled}
              onChange={(e) => setHideCancelled(e.target.checked)}
            />
            <ToolbarSpacer />
            <Dropdown
              label="Columns"
              icon={<FiColumns />}
              closeOnSelect={false}
              width="w-52"
            >
              <DropdownLabel>Visible columns</DropdownLabel>
              {COLUMNS.map((column) => (
                <DropdownCheckbox
                  key={column.key}
                  checked={columnConfig[column.key]}
                  onChange={() => toggleColumn(column.key)}
                  disabled={
                    columnConfig[column.key] && visibleColumns.length === 1
                  }
                >
                  {column.label}
                </DropdownCheckbox>
              ))}
            </Dropdown>
          </>
        }
        footer={
          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={total}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="orders"
          />
        }
      >
        <Table accented>
          <THead>
            {visibleColumns.map((column) => (
              <Th
                key={column.key}
                align={column.key === 'price' ? 'right' : 'left'}
                sortable={SORTABLE_COLUMNS.has(column.key)}
                active={sortConfig.key === column.key}
                direction={sortConfig.direction}
                onSort={() => handleSort(column.key)}
              >
                {column.label}
              </Th>
            ))}
          </THead>
          <TBody>
            {isLoading ? (
              <SkeletonRows rows={8} cols={visibleColumns.length} />
            ) : sortedOrders.length === 0 ? (
              <TableEmpty
                colSpan={visibleColumns.length}
                icon={<FiPackage />}
                title="No orders found"
                description="Try a different search or clear the filters."
              />
            ) : (
              sortedOrders.map((group) => {
                const status = getOrderStatus(group.history);
                return (
                  <Tr
                    key={group.history.id}
                    accent={status.tone}
                    onClick={() => handleItemClick(group.history?.id)}
                  >
                    {visibleColumns.map((column) =>
                      renderCell(column.key, group, status),
                    )}
                  </Tr>
                );
              })
            )}
          </TBody>
        </Table>
      </TableCard>

      {openNoteGroup && (
        <div
          ref={notePopoverRef}
          role="dialog"
          aria-label={`Note for order #${openNoteGroup.history.id}`}
          style={notePosition}
          className="fixed z-30 w-72 rounded-xl border border-gray-200 bg-white shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-gray-100 py-1.5 pl-3 pr-1.5">
            <p className="text-xs font-semibold text-gray-900">
              Note · #{openNoteGroup.history.id}
            </p>
            <IconButton
              label="Close note"
              icon={<FiX />}
              size="sm"
              onClick={() => setOpenNoteId(null)}
            />
          </div>
          <div className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words px-3 py-2.5 text-sm text-gray-700">
            {openNoteText?.trim() ? (
              openNoteText
            ) : (
              <span className="italic text-gray-400">No notes added</span>
            )}
          </div>
        </div>
      )}

      <Modal
        open={Boolean(deliveryHistory)}
        onClose={() => setDeliveryHistory(null)}
        title="Pathao delivery history"
        description={
          deliveryHistory &&
          [deliveryHistory.name, deliveryHistory.phone]
            .filter(Boolean)
            .join(' · ')
        }
        size="lg"
        footer={<Button onClick={() => setDeliveryHistory(null)}>Close</Button>}
      >
        {deliveryHistory?.checkedAt && (
          <p className="mb-3 text-xs text-gray-500">
            Checked {new Date(deliveryHistory.checkedAt).toLocaleString('en-GB')}.
            A number is asked again after 24 hours.
          </p>
        )}
        {deliveryHistory && !deliveryHistory.found && (
          <p className="text-sm text-gray-600">
            Pathao has no delivery record for this number.
          </p>
        )}
        {deliveryHistory?.rating && (
          <p className="mb-3 text-sm text-gray-600">
            Pathao rating:{' '}
            <span className="font-semibold text-gray-900">
              {getPathaoRating(deliveryHistory).label}
            </span>
          </p>
        )}
        {deliveryHistory?.total > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Total deliveries', value: deliveryHistory.total },
              {
                label: 'Delivered',
                value: deliveryHistory.delivered,
                className: 'text-emerald-600',
              },
              {
                label: 'Not delivered',
                value: deliveryHistory.notDelivered,
                className: 'text-red-600',
              },
              {
                label: 'Success ratio',
                value: `${deliveryHistory.successRatio}%`,
                className:
                  successRatio >= 80
                    ? 'text-emerald-600'
                    : successRatio >= 50
                      ? 'text-amber-600'
                      : 'text-red-600',
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border border-gray-200 p-3"
              >
                <p className="text-xs font-medium text-gray-500">
                  {stat.label}
                </p>
                <p
                  className={cx(
                    'mt-1 text-xl font-semibold tabular-nums text-gray-900',
                    stat.className,
                  )}
                >
                  {stat.value}
                </p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </>
  );
};

// Orders and customization requests share this page as two tabs, selected
// by `?tab=custom` so links, refreshes and the back button keep the tab.
// A panel mounts the first time its tab is opened and then stays mounted
// (hidden) so switching back keeps its filters, page and scroll position.
const ShowOrders = ({ data }) => {
  const router = useRouter();
  const { can } = useAdminAccess();
  // The page opens with either permission; each tab needs its own.
  const allowedTabs = PAGE_TABS.filter((item) =>
    can(item.value === 'custom' ? P.CUSTOMIZATIONS_VIEW : P.ORDERS_VIEW),
  );
  const wanted = router.query.tab === 'custom' ? 'custom' : 'orders';
  const tab = allowedTabs.some((item) => item.value === wanted)
    ? wanted
    : allowedTabs[0]?.value || 'orders';

  const [visitedTabs, setVisitedTabs] = useState(() => ({ [tab]: true }));

  useEffect(() => {
    setVisitedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
  }, [tab]);

  const handleTabChange = (value) => {
    router.replace(
      {
        pathname: router.pathname,
        query: value === 'custom' ? { tab: 'custom' } : {},
      },
      undefined,
      { shallow: true, scroll: false },
    );
  };

  const { newOrders, newCustomizations } = useAdminBadgeCounts();
  const tabCounts = { orders: newOrders, custom: newCustomizations };

  // Nothing to switch between when the role covers only one of the tabs.
  const tabs =
    allowedTabs.length > 1 ? (
      <Tabs
        value={tab}
        onChange={handleTabChange}
        tabs={allowedTabs.map((item) => ({
          ...item,
          count: tabCounts[item.value],
        }))}
      />
    ) : null;

  return (
    <AdminPage title={tab === 'custom' ? 'Customization requests' : 'Orders'}>
      {visitedTabs.orders && (
        <div hidden={tab !== 'orders'}>
          <OrdersPanel data={data} tabs={tabs} active={tab === 'orders'} />
        </div>
      )}
      {visitedTabs.custom && (
        <div hidden={tab !== 'custom'}>
          <CustomizationRequestsPanel tabs={tabs} />
        </div>
      )}
    </AdminPage>
  );
};

export default ShowOrders;

// The region list (used for address options) is the same for everyone and
// rarely changes. Building it statically means anonymous requests to this URL
// no longer trigger a server render plus an external API call; the admin
// check and all order data stay client-side as before.
export async function getStaticProps() {
  try {
    const data = await fetchRegionsData();
    return { props: { data }, revalidate: 86400 };
  } catch (error) {
    console.error('Could not load regions:', error.message);
    // Outside the build, throwing keeps the last good region list online.
    if (!isBuildPhase()) throw error;
    return { props: { data: { module: [] } }, revalidate: 300 };
  }
}
