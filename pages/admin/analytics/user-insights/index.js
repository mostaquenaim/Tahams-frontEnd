import React, { useState } from 'react';
import Link from 'next/link';
import { FiAlertCircle, FiCheckCircle, FiClock, FiHome, FiPackage, FiRotateCcw, FiXCircle } from 'react-icons/fi';
import { AdminPage, Badge, Input, PageHeader, StatCard, StatGrid } from '../../../../components/Admin';
import {
  DateRangeBar,
  ExportButton,
  ReportError,
  ReportNote,
  ReportTable,
  bdDateTime,
  count,
  downloadWorkbook,
  duration,
  exportFileName,
  fetchAllPages,
  percent,
  useDebounced,
} from '../../../../components/Admin/Reports';
import useReport, { fetchReport } from '../../../../Hooks/useReport';
import useAxiosSecure from '../../../../Hooks/useAxiosSecure';
import { useAdminAccess } from '../../../../Contexts/AdminAccessContext';
import { formatRange, presetRange } from '../../../../utils/reportRange';

// Order insights: how long orders take at each step, cancels and returns,
// and open orders that haven't moved. (Route kept as user-insights so old
// links still work.)

const stuckDaysOf = (text) => {
  const n = Number(text);
  return /^\d+$/.test(String(text)) && n >= 1 && n <= 365 ? n : 3;
};

const OrderInsights = () => {
  const axiosSecure = useAxiosSecure();
  const { canOpen } = useAdminAccess();
  const canOpenOrders = canOpen('/admin/show/show-order-details/[id]');
  const [range, setRangeState] = useState(() => presetRange('30d'));
  const [stuckText, setStuckText] = useState('3');
  const stuckDays = useDebounced(stuckDaysOf(stuckText), 400);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const params = { from: range.from, to: range.to, stuckDays, page, pageSize };
  const { data, errorMessage, isPending, isFetching, refetch } = useReport('operations', params);
  const k = data?.kpis;

  const firstPage = (fn) => (...args) => {
    setPage(1);
    fn(...args);
  };

  const exportOperations = async () => {
    const all = await fetchAllPages((p, size) =>
      fetchReport(axiosSecure, 'operations', { ...params, page: p, pageSize: size }).then((d) => d.stuck),
    );
    const d = await fetchReport(axiosSecure, 'operations', { ...params, page: 1, pageSize: 1 });
    const notes = [
      `Order insights, orders placed ${formatRange(range.from, range.to)} (Bangladesh time)`,
      `Generated ${d.range.generatedAt}`,
    ];
    await downloadWorkbook(exportFileName('order-insights', range), [
      {
        name: 'Summary',
        notes,
        columns: [
          { label: 'Measure', value: (r) => r[0] },
          { label: 'Value', value: (r) => r[1], type: 'decimal' },
        ],
        rows: [
          ['Orders placed', d.kpis.orders],
          ['Open or completed (not cancelled/returned)', d.kpis.activeOrders],
          ['Delivered', d.kpis.deliveredOrders],
          ['Cancelled', d.kpis.cancelledOrders],
          ['Returned', d.kpis.returnedOrders],
          ['Cancel rate (%)', d.kpis.cancelRate === null ? null : d.kpis.cancelRate * 100],
          ['Return rate (%)', d.kpis.returnRate === null ? null : d.kpis.returnRate * 100],
          ['Pickup orders', d.kpis.pickupOrders],
          ['Home delivery orders', d.kpis.homeDeliveryOrders],
        ],
      },
      {
        name: 'Step times',
        notes: [...notes, 'Hours. Only orders with both dates are counted; a skipped step is left out.'],
        columns: [
          { label: 'Step', value: (r) => r.label },
          { label: 'Orders measured', value: (r) => r.orders, type: 'number' },
          { label: 'Average hours', value: (r) => r.avgHours, type: 'decimal' },
          { label: 'Median hours', value: (r) => r.medianHours, type: 'decimal' },
          { label: 'Dates recorded out of order (left out)', value: (r) => r.outOfOrder, type: 'number' },
        ],
        rows: d.steps,
      },
      {
        name: 'Cancel and return reasons',
        notes,
        columns: [
          { label: 'Reason', value: (r) => r.reason },
          { label: 'Requests', value: (r) => r.requests, type: 'number' },
          { label: 'Approved', value: (r) => r.approved, type: 'number' },
          { label: 'Rejected', value: (r) => r.rejected, type: 'number' },
          { label: 'Waiting', value: (r) => r.pending, type: 'number' },
          { label: 'Units taken off', value: (r) => r.unitsRemoved, type: 'number' },
        ],
        rows: d.reasons,
      },
      {
        name: 'Stuck orders',
        notes: [
          `Open orders not handed to the courier, placed more than ${stuckDays} days ago (as of ${d.range.generatedAt}).`,
          d.phonesMasked ? 'Phone numbers are masked for your role.' : '',
          all.truncated ? `First ${all.rows.length} of ${all.total} orders only.` : '',
        ],
        columns: [
          { label: 'Order', value: (r) => r.orderId, type: 'number' },
          { label: 'Placed (BD time)', value: (r) => r.placedAt },
          { label: 'Days waiting', value: (r) => r.ageDays, type: 'number' },
          { label: 'Status', value: (r) => r.status },
          { label: 'Last step', value: (r) => r.lastStep },
          { label: 'Pickup', value: (r) => (r.pickup ? 'Yes' : 'No') },
          { label: 'Customer', value: (r) => r.name },
          { label: 'Phone', value: (r) => r.phone },
        ],
        rows: all.rows,
      },
    ]);
  };

  return (
    <AdminPage title="Order insights">
      <PageHeader
        title="Order insights"
        description="How long orders take at each step, cancels and returns, and open orders that haven't moved."
      />
      <DateRangeBar
        value={range}
        onChange={firstPage(setRangeState)}
        onRefresh={() => refetch()}
        isFetching={isFetching}
        actions={<ExportButton onExport={exportOperations} disabled={!data} />}
      />

      {errorMessage && <ReportError message={errorMessage} onRetry={() => refetch()} />}

      <StatGrid cols={4}>
        <StatCard
          label="Orders placed"
          value={k ? count(k.orders) : '…'}
          hint={k ? `${count(k.activeOrders)} not cancelled or returned` : undefined}
          icon={<FiPackage />}
          tone="info"
        />
        <StatCard label="Delivered" value={k ? count(k.deliveredOrders) : '…'} icon={<FiCheckCircle />} tone="success" />
        <StatCard
          label="Cancel rate"
          value={k ? percent(k.cancelRate) : '…'}
          hint={k ? `${count(k.cancelledOrders)} cancelled` : undefined}
          icon={<FiXCircle />}
          tone="danger"
        />
        <StatCard
          label="Return rate"
          value={k ? percent(k.returnRate) : '…'}
          hint={k ? `${count(k.returnedOrders)} returned` : undefined}
          icon={<FiRotateCcw />}
          tone="warning"
        />
      </StatGrid>
      <StatGrid cols={2}>
        <StatCard label="Home delivery" value={k ? count(k.homeDeliveryOrders) : '…'} icon={<FiHome />} />
        <StatCard label="Pickup" value={k ? count(k.pickupOrders) : '…'} icon={<FiPackage />} />
      </StatGrid>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="min-w-0">
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Time between steps</h2>
          <ReportTable
            loading={isPending}
            rows={data?.steps}
            rowKey={(r) => r.key}
            columns={[
              { key: 'label', label: 'Step', truncate: true },
              { key: 'orders', label: 'Orders', align: 'right', render: (r) => count(r.orders) },
              { key: 'avgHours', label: 'Average', align: 'right', render: (r) => duration(r.avgHours) },
              { key: 'medianHours', label: 'Median', align: 'right', render: (r) => duration(r.medianHours) },
            ]}
          />
          <ReportNote className="mt-2">
            Only orders with both dates count towards a step. A skipped step is left out, not counted as zero.
            {data?.steps?.some((s) => s.outOfOrder > 0) &&
              ` ${count(data.steps.reduce((n, s) => n + s.outOfOrder, 0))} step(s) were recorded out of order and are left out.`}
          </ReportNote>
        </div>
        <div className="min-w-0">
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Cancel and return reasons</h2>
          <ReportTable
            loading={isPending}
            rows={data?.reasons}
            rowKey={(r) => r.reason}
            emptyTitle="No cancel or return requests"
            emptyDescription="Requests made by customers on orders from this range show here."
            columns={[
              { key: 'reason', label: 'Reason', truncate: true },
              { key: 'requests', label: 'Requests', align: 'right', render: (r) => count(r.requests) },
              { key: 'approved', label: 'Approved', align: 'right', render: (r) => count(r.approved) },
              { key: 'rejected', label: 'Rejected', align: 'right', render: (r) => count(r.rejected) },
              { key: 'pending', label: 'Waiting', align: 'right', render: (r) => count(r.pending) },
            ]}
          />
          <ReportNote className="mt-2">
            Customer requests only. Orders the shop marked Cancelled or Returned itself are in the rates above.
          </ReportNote>
        </div>
      </div>

      <h2 className="mb-3 mt-8 flex items-center gap-2 text-sm font-semibold text-gray-900">
        <FiAlertCircle className="h-4 w-4 text-amber-500" />
        Stuck orders
      </h2>
      <ReportTable
        loading={isPending || (isFetching && !data?.stuck?.items?.length)}
        rows={data?.stuck?.items}
        rowKey={(r) => r.orderId}
        itemLabel="orders"
        paging={data?.stuck}
        onPageChange={setPage}
        onPageSizeChange={firstPage(setPageSize)}
        emptyTitle="No stuck orders"
        emptyDescription={`Every open order placed more than ${stuckDays} days ago has been handed to the courier.`}
        toolbar={
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <FiClock className="h-4 w-4 text-gray-400" />
            Open and not handed to the courier for more than
            <Input
              size="sm"
              type="number"
              min={1}
              value={stuckText}
              onChange={firstPage((e) => setStuckText(e.target.value))}
              className="w-16"
              aria-label="Days"
            />
            days
          </label>
        }
        columns={[
          {
            key: 'orderId',
            label: 'Order',
            nowrap: true,
            render: (r) =>
              canOpenOrders ? (
                <Link
                  href={`/admin/show/show-order-details/${r.orderId}`}
                  className="font-medium text-gray-900 underline-offset-2 hover:underline"
                >
                  #{r.orderId}
                </Link>
              ) : (
                `#${r.orderId}`
              ),
          },
          { key: 'placedAt', label: 'Placed', nowrap: true, render: (r) => bdDateTime(r.placedAt) },
          {
            key: 'ageDays',
            label: 'Waiting',
            align: 'right',
            render: (r) => <Badge tone={r.ageDays >= 7 ? 'danger' : 'warning'}>{count(r.ageDays)} d</Badge>,
          },
          { key: 'lastStep', label: 'Last step', nowrap: true },
          { key: 'customer', label: 'Customer', truncate: true, render: (r) => r.name || '—' },
          { key: 'phone', label: 'Phone', nowrap: true, render: (r) => r.phone || '—' },
          { key: 'pickup', label: 'Delivery', render: (r) => (r.pickup ? <Badge tone="info">Pickup</Badge> : 'Home') },
        ]}
      />
      <ReportNote className="mt-2">
        As of now, whatever the dates above. Looks back two years.
        {data?.phonesMasked ? ' Phone numbers are masked for your role.' : ''}
      </ReportNote>
    </AdminPage>
  );
};

export default OrderInsights;
