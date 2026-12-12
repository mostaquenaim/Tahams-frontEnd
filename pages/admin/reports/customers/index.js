import React, { useState } from 'react';
import { FiRepeat, FiUserCheck, FiUserPlus, FiUsers } from 'react-icons/fi';
import { AdminPage, Badge, PageHeader, StatCard, StatGrid } from '../../../../components/Admin';
import {
  DateRangeBar,
  ExportButton,
  ReportError,
  ReportNote,
  ReportTable,
  bdDateTime,
  count,
  downloadWorkbook,
  exportFileName,
  fetchAllPages,
  percent,
  taka,
} from '../../../../components/Admin/Reports';
import useReport, { fetchReport } from '../../../../Hooks/useReport';
import useAxiosSecure from '../../../../Hooks/useAxiosSecure';
import { formatRange, presetRange } from '../../../../utils/reportRange';

const CustomersReport = () => {
  const axiosSecure = useAxiosSecure();
  const [range, setRangeState] = useState(() => presetRange('30d'));
  const [sort, setSort] = useState({ key: 'spend', dir: 'desc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const params = { from: range.from, to: range.to, sort: sort.key, dir: sort.dir, page, pageSize };
  const { data, errorMessage, isPending, isFetching, refetch } = useReport('customers', params);
  const k = data?.kpis;
  const moneyHidden = !!data?.moneyHidden;

  const firstPage = (fn) => (...args) => {
    setPage(1);
    fn(...args);
  };
  const onSort = firstPage((key) =>
    setSort((s) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' })),
  );
  // without finance:view the backend ranks by orders instead of spend
  const activeSort = moneyHidden && sort.key === 'spend' ? { key: 'orders', dir: sort.dir } : sort;

  const exportCustomers = async () => {
    const all = await fetchAllPages((p, size) =>
      fetchReport(axiosSecure, 'customers', { ...params, page: p, pageSize: size }).then((d) => d.customers),
    );
    const d = await fetchReport(axiosSecure, 'customers', { from: range.from, to: range.to, pageSize: 1 });
    const notes = [
      `Customers, ${formatRange(range.from, range.to)} (Bangladesh time). Cancelled and returned orders are not counted.`,
      'Guests are grouped by phone number; accounts by email.',
      d.phonesMasked ? 'Phone numbers are masked for your role.' : '',
      d.moneyHidden ? 'Spend is hidden for your role.' : '',
      `Generated ${d.range.generatedAt}`,
      all.truncated ? `First ${all.rows.length} of ${all.total} customers only.` : '',
    ];
    await downloadWorkbook(exportFileName('customers', range), [
      {
        name: 'Customers',
        notes,
        columns: [
          { label: 'Name', value: (r) => r.name },
          { label: 'Type', value: (r) => (r.type === 'guest' ? 'Guest' : 'Account') },
          { label: 'Email', value: (r) => r.email },
          { label: 'Phone', value: (r) => r.phone },
          { label: 'Region', value: (r) => r.region },
          { label: 'Orders in range', value: (r) => r.orders, type: 'number' },
          ...(d.moneyHidden ? [] : [{ label: 'Spend in range', value: (r) => r.spend, type: 'money' }]),
          { label: 'First order ever (BD time)', value: (r) => r.firstOrderAt },
          { label: 'Last order in range (BD time)', value: (r) => r.lastOrderAt },
          { label: 'New in range', value: (r) => (r.isNew ? 'Yes' : 'No') },
        ],
        rows: all.rows,
      },
      {
        name: 'Regions',
        notes,
        columns: [
          { label: 'Region', value: (r) => r.region },
          { label: 'Customers', value: (r) => r.customers, type: 'number' },
          { label: 'Orders', value: (r) => r.orders, type: 'number' },
          ...(d.moneyHidden ? [] : [{ label: 'Spend', value: (r) => r.spend, type: 'money' }]),
        ],
        rows: d.byRegion,
      },
      {
        name: 'Summary',
        notes,
        columns: [
          { label: 'Measure', value: (r) => r[0] },
          { label: 'Value', value: (r) => r[1], type: 'number' },
        ],
        rows: [
          ['Customers', d.kpis.customers],
          ['New customers', d.kpis.newCustomers],
          ['Returning customers', d.kpis.returningCustomers],
          ['Customers with 2+ orders in range', d.kpis.repeatCustomers],
          ['Account customers', d.kpis.accountCustomers],
          ['Guest customers', d.kpis.guestCustomers],
          ['Orders by account customers', d.kpis.accountOrders],
          ['Orders by guests', d.kpis.guestOrders],
          ...(d.moneyHidden ? [] : [['Spend (৳)', d.kpis.spend]]),
        ],
      },
    ]);
  };

  return (
    <AdminPage title="Customer report">
      <PageHeader
        title="Customer report"
        description="Who buys, how often, and from where. Cancelled and returned orders are not counted."
      />
      <DateRangeBar
        value={range}
        onChange={firstPage(setRangeState)}
        onRefresh={() => refetch()}
        isFetching={isFetching}
        actions={<ExportButton onExport={exportCustomers} disabled={!data} />}
      />

      {errorMessage && <ReportError message={errorMessage} onRetry={() => refetch()} />}

      <StatGrid cols={4}>
        <StatCard
          label="Customers"
          value={k ? count(k.customers) : '…'}
          hint={moneyHidden ? undefined : k ? `${taka(k.spend)} spent` : undefined}
          icon={<FiUsers />}
          tone="info"
        />
        <StatCard
          label="New"
          value={k ? count(k.newCustomers) : '…'}
          hint="First order ever is in this range"
          icon={<FiUserPlus />}
          tone="success"
        />
        <StatCard
          label="Returning"
          value={k ? count(k.returningCustomers) : '…'}
          hint="Ordered before this range too"
          icon={<FiUserCheck />}
        />
        <StatCard
          label="Repeat rate"
          value={k ? percent(k.repeatRate) : '…'}
          hint={k ? `${count(k.repeatCustomers)} ordered 2+ times in range` : undefined}
          icon={<FiRepeat />}
          tone="warning"
        />
      </StatGrid>
      <StatGrid cols={2}>
        <StatCard
          label="Account customers"
          value={k ? count(k.accountCustomers) : '…'}
          hint={k ? `${count(k.accountOrders)} orders` : undefined}
        />
        <StatCard
          label="Guest customers"
          value={k ? count(k.guestCustomers) : '…'}
          hint={k ? `${count(k.guestOrders)} orders · grouped by phone number` : undefined}
        />
      </StatGrid>

      {(moneyHidden || data?.phonesMasked) && (
        <ReportNote className="-mt-2 mb-6">
          {[moneyHidden && 'Spend is hidden', data?.phonesMasked && 'phone numbers are masked']
            .filter(Boolean)
            .join(' and ')}{' '}
          for your role.
        </ReportNote>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Customers</h2>
          <ReportTable
            loading={isPending || (isFetching && !data?.customers?.items?.length)}
            rows={data?.customers?.items}
            rowKey={(r) => r.key}
            itemLabel="customers"
            sort={activeSort}
            onSort={onSort}
            paging={data?.customers}
            onPageChange={setPage}
            onPageSizeChange={firstPage(setPageSize)}
            emptyTitle="No customers in this range"
            columns={[
              {
                key: 'name',
                label: 'Customer',
                render: (r) => (
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="block max-w-[12rem] truncate font-medium text-gray-900 sm:max-w-[16rem]" title={r.name || ''}>
                        {r.name || 'No name'}
                      </span>
                      {r.type === 'guest' ? <Badge>Guest</Badge> : null}
                      {r.isNew ? <Badge tone="success">New</Badge> : null}
                    </div>
                    <div className="max-w-[14rem] truncate text-xs text-gray-500 sm:max-w-[20rem]" title={r.email || ''}>
                      {[r.email, r.phone].filter(Boolean).join(' · ') || '—'}
                    </div>
                  </div>
                ),
              },
              { key: 'region', label: 'Region', truncate: true, render: (r) => r.region || '—' },
              { key: 'orders', label: 'Orders', align: 'right', sortKey: 'orders', render: (r) => count(r.orders) },
              ...(moneyHidden
                ? []
                : [{ key: 'spend', label: 'Spend', align: 'right', sortKey: 'spend', render: (r) => taka(r.spend) }]),
              {
                key: 'lastOrderAt',
                label: 'Last order',
                sortKey: 'lastOrder',
                nowrap: true,
                render: (r) => bdDateTime(r.lastOrderAt),
              },
            ]}
          />
        </div>
        <div className="min-w-0">
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Regions</h2>
          <ReportTable
            loading={isPending}
            rows={data?.byRegion}
            rowKey={(r) => r.region}
            columns={[
              { key: 'region', label: 'Region', truncate: true },
              { key: 'customers', label: 'Customers', align: 'right', render: (r) => count(r.customers) },
              { key: 'orders', label: 'Orders', align: 'right', render: (r) => count(r.orders) },
              ...(moneyHidden ? [] : [{ key: 'spend', label: 'Spend', align: 'right', render: (r) => taka(r.spend) }]),
            ]}
          />
        </div>
      </div>
      <ReportNote className="mt-3">
        A guest gets a new email on every device, so guests are counted by phone number. Accounts are counted by email.
        A customer&apos;s region is the one on their latest order.
      </ReportNote>
    </AdminPage>
  );
};

export default CustomersReport;
