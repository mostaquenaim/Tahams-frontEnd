import React, { useMemo, useState } from 'react';
import {
  FiBarChart2,
  FiDollarSign,
  FiPackage,
  FiRotateCcw,
  FiShoppingBag,
  FiTag,
  FiTrendingUp,
  FiTruck,
} from 'react-icons/fi';
import {
  AdminPage,
  Badge,
  Button,
  Modal,
  PageHeader,
  SearchInput,
  Section,
  Select,
  StatCard,
  StatGrid,
  Tabs,
} from '../../../../components/Admin';
import {
  DateRangeBar,
  DISCOUNT_SOURCE_LABELS,
  ExportButton,
  LoadingBlock,
  ReportError,
  ReportNote,
  ReportTable,
  Segmented,
  TrendChart,
  count,
  downloadWorkbook,
  exportFileName,
  fetchAllPages,
  percent,
  taka,
  useDebounced,
} from '../../../../components/Admin/Reports';
import useReport, { fetchReport } from '../../../../Hooks/useReport';
import useAxiosSecure from '../../../../Hooks/useAxiosSecure';
import { useAdminAccess } from '../../../../Contexts/AdminAccessContext';
import { defaultGroupBy, formatRange, presetRange, rangeDays } from '../../../../utils/reportRange';

const GROUP_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: 'day', label: 'By day' },
  { value: 'week', label: 'By week (Sat–Fri)' },
  { value: 'month', label: 'By month' },
];

/* ------------------------------------------------------------------ */
/* Overview tab                                                        */
/* ------------------------------------------------------------------ */

function SalesOverview({ range, setRange }) {
  const axiosSecure = useAxiosSecure();
  const [group, setGroup] = useState('auto');
  const [metric, setMetric] = useState('revenue');
  const [showAllRegions, setShowAllRegions] = useState(false);
  const groupBy = group === 'auto' ? defaultGroupBy(rangeDays(range.from, range.to)) : group;
  const params = { from: range.from, to: range.to, groupBy };
  const { data, errorMessage, isPending, isFetching, refetch } = useReport('sales', params);
  const k = data?.kpis;

  const exportSales = async () => {
    const d = await fetchReport(axiosSecure, 'sales', params);
    const kk = d.kpis;
    const notes = [`Sales report, ${formatRange(range.from, range.to)} (Bangladesh time)`, `Generated ${d.range.generatedAt}`];
    await downloadWorkbook(exportFileName('sales', range), [
      {
        name: 'Summary',
        notes,
        columns: [
          { label: 'Measure', value: (r) => r[0] },
          { label: 'Value', value: (r) => r[1], type: 'number' },
        ],
        rows: [
          ['Revenue (৳)', kk.revenue],
          ['Item revenue (৳)', kk.itemsRevenue],
          ['Delivery fees (৳)', kk.deliveryRevenue],
          ['Orders', kk.orders],
          ['Average order value (৳)', kk.avgOrderValue],
          ['Units sold', kk.unitsSold],
          ['Delivered orders', kk.deliveredOrders],
          ['Delivered revenue (৳)', kk.deliveredRevenue],
          ['Revenue from discounted items (৳)', kk.discountedRevenue],
          ['Discounted units', kk.discountedUnits],
          ['Orders placed (all)', kk.ordersPlaced],
          ['Cancelled orders', kk.cancelledOrders],
          ['Returned orders', kk.returnedOrders],
          ['Items value cancelled/returned (৳)', kk.removedItemsValue],
          ['Units cancelled/returned', kk.removedUnits],
          ['Order lines without a saved original (old orders)', kk.linesWithoutOriginal],
        ],
      },
      {
        name: `Trend by ${d.range.groupBy}`,
        notes,
        columns: [
          { label: d.range.groupBy === 'week' ? 'Week from (Saturday)' : d.range.groupBy === 'month' ? 'Month' : 'Date', value: (r) => r.bucket },
          { label: 'Orders', value: (r) => r.orders, type: 'number' },
          { label: 'Revenue', value: (r) => r.revenue, type: 'money' },
          { label: 'Units', value: (r) => r.units, type: 'number' },
        ],
        rows: d.trend,
      },
      {
        name: 'Payment methods',
        notes,
        columns: [
          { label: 'Payment method', value: (r) => r.name },
          { label: 'Orders', value: (r) => r.orders, type: 'number' },
          { label: 'Revenue', value: (r) => r.revenue, type: 'money' },
          { label: 'Share of revenue', value: (r) => r.share, type: 'percent' },
        ],
        rows: d.byPaymentMethod,
      },
      {
        name: 'Regions',
        notes,
        columns: [
          { label: 'Region', value: (r) => r.region },
          { label: 'City / area', value: (r) => r.city },
          { label: 'Orders', value: (r) => r.orders, type: 'number' },
          { label: 'Revenue', value: (r) => r.revenue, type: 'money' },
        ],
        rows: d.byRegion,
      },
      {
        name: 'Product types',
        notes,
        columns: [
          { label: 'Product type', value: (r) => r.name },
          { label: 'Units', value: (r) => r.units, type: 'number' },
          { label: 'Orders', value: (r) => r.orders, type: 'number' },
          { label: 'Revenue', value: (r) => r.revenue, type: 'money' },
        ],
        rows: d.byProductType,
      },
      {
        name: 'Discounts',
        notes: [...notes, 'Lines from before discounts were saved at checkout count as "No discount, or not recorded".'],
        columns: [
          { label: 'Discount', value: (r) => DISCOUNT_SOURCE_LABELS[r.source] || r.source },
          { label: 'Order lines', value: (r) => r.lines, type: 'number' },
          { label: 'Units', value: (r) => r.units, type: 'number' },
          { label: 'Revenue', value: (r) => r.revenue, type: 'money' },
          { label: 'Average discount %', value: (r) => r.avgPercent, type: 'decimal' },
        ],
        rows: d.byDiscountSource,
      },
    ]);
  };

  const regions = data?.byRegion || [];
  const shownRegions = showAllRegions ? regions : regions.slice(0, 10);

  return (
    <>
      <DateRangeBar
        value={range}
        onChange={setRange}
        onRefresh={() => refetch()}
        isFetching={isFetching}
        actions={<ExportButton onExport={exportSales} disabled={!data} />}
      >
        <Select value={group} onValueChange={setGroup} width="w-full sm:w-44" aria-label="Group the trend">
          {GROUP_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </DateRangeBar>

      {errorMessage && <ReportError message={errorMessage} onRetry={() => refetch()} />}

      <StatGrid cols={4}>
        <StatCard
          label="Revenue"
          value={k ? taka(k.revenue) : '…'}
          hint={k ? `Items ${taka(k.itemsRevenue)} + delivery ${taka(k.deliveryRevenue)}` : undefined}
          icon={<FiDollarSign />}
          tone="success"
        />
        <StatCard
          label="Orders"
          value={k ? count(k.orders) : '…'}
          hint={k ? `${count(k.ordersPlaced)} placed in total` : undefined}
          icon={<FiShoppingBag />}
          tone="info"
        />
        <StatCard
          label="Average order value"
          value={k ? taka(k.avgOrderValue) : '…'}
          icon={<FiTrendingUp />}
        />
        <StatCard label="Units sold" value={k ? count(k.unitsSold) : '…'} icon={<FiPackage />} />
      </StatGrid>
      <StatGrid cols={4}>
        <StatCard
          label="Delivered"
          value={k ? count(k.deliveredOrders) : '…'}
          hint={k ? `${taka(k.deliveredRevenue)} from delivered orders` : undefined}
          icon={<FiTruck />}
          tone="success"
        />
        <StatCard
          label="Sold at a discount"
          value={k ? taka(k.discountedRevenue) : '…'}
          hint={k ? `${count(k.discountedUnits)} units` : undefined}
          icon={<FiTag />}
          tone="warning"
        />
        <StatCard
          label="Delivery fees"
          value={k ? taka(k.deliveryRevenue) : '…'}
          hint="Counted once per order"
          icon={<FiTruck />}
        />
        <StatCard
          label="Cancelled / returned"
          value={k ? `${count(k.cancelledOrders)} / ${count(k.returnedOrders)}` : '…'}
          hint={k ? `${taka(k.removedItemsValue)} of items (${count(k.removedUnits)} units) taken off orders` : undefined}
          icon={<FiRotateCcw />}
          tone="danger"
        />
      </StatGrid>
      {k?.linesWithoutOriginal > 0 && (
        <ReportNote className="-mt-3 mb-6">
          {count(k.linesWithoutOriginal)} order line(s) in this range are from before the shop saved each line as ordered, so
          what was cancelled or returned from them isn&apos;t known and isn&apos;t counted above.
        </ReportNote>
      )}

      <Section
        title="Trend"
        icon={<FiTrendingUp />}
        actions={
          <Segmented
            label="Chart"
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'revenue', label: 'Revenue' },
              { value: 'orders', label: 'Orders' },
              { value: 'units', label: 'Units' },
            ]}
          />
        }
      >
        {isPending && !data ? (
          <LoadingBlock />
        ) : (
          <TrendChart data={data?.trend} groupBy={data?.range?.groupBy || groupBy} metric={metric} />
        )}
      </Section>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div>
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Payment methods</h2>
          <ReportTable
            loading={isPending}
            rows={data?.byPaymentMethod}
            rowKey={(r) => r.name}
            columns={[
              { key: 'name', label: 'Method', truncate: true },
              { key: 'orders', label: 'Orders', align: 'right', render: (r) => count(r.orders) },
              { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => taka(r.revenue) },
              { key: 'share', label: 'Share', align: 'right', render: (r) => percent(r.share) },
            ]}
          />
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Discounts</h2>
          <ReportTable
            loading={isPending}
            rows={data?.byDiscountSource}
            rowKey={(r) => r.source}
            columns={[
              { key: 'source', label: 'Discount', render: (r) => DISCOUNT_SOURCE_LABELS[r.source] || r.source },
              { key: 'units', label: 'Units', align: 'right', render: (r) => count(r.units) },
              { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => taka(r.revenue) },
              { key: 'avg', label: 'Avg. off', align: 'right', render: (r) => (r.avgPercent === null ? '—' : `${r.avgPercent}%`) },
            ]}
          />
          <ReportNote className="mt-2">
            Shown as revenue at the discounted price. Orders from before discounts were saved at checkout fall under
            &ldquo;No discount, or not recorded&rdquo;.
          </ReportNote>
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Product types</h2>
          <ReportTable
            loading={isPending}
            rows={data?.byProductType}
            rowKey={(r) => r.id ?? r.name}
            columns={[
              { key: 'name', label: 'Product type', truncate: true },
              { key: 'units', label: 'Units', align: 'right', render: (r) => count(r.units) },
              { key: 'orders', label: 'Orders', align: 'right', render: (r) => count(r.orders) },
              { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => taka(r.revenue) },
            ]}
          />
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Regions</h2>
          <ReportTable
            loading={isPending}
            rows={shownRegions}
            rowKey={(r) => `${r.region}|${r.city}`}
            columns={[
              { key: 'region', label: 'Region', truncate: true },
              { key: 'city', label: 'City / area', truncate: true },
              { key: 'orders', label: 'Orders', align: 'right', render: (r) => count(r.orders) },
              { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => taka(r.revenue) },
            ]}
          />
          {regions.length > 10 && (
            <div className="mt-2">
              <Button size="sm" variant="ghost" onClick={() => setShowAllRegions((v) => !v)}>
                {showAllRegions ? 'Show top 10' : `Show all ${regions.length}`}
              </Button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Products tab                                                        */
/* ------------------------------------------------------------------ */

const productColumns = (rank) => [
  ...(rank ? [{ key: 'rank', label: '#', render: (r) => r.rank }] : []),
  { key: 'name', label: 'Product', truncate: true },
  { key: 'units', label: 'Units', align: 'right', render: (r) => count(r.units) },
  { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => taka(r.revenue) },
];

function ProductsTab({ range, setRange }) {
  const axiosSecure = useAxiosSecure();
  const { canOpen } = useAdminAccess();
  const [sort, setSort] = useState({ key: 'units', dir: 'desc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const [selected, setSelected] = useState(null);

  const base = { from: range.from, to: range.to };
  const params = { ...base, sort: sort.key, dir: sort.dir, page, pageSize, q };
  const { data, errorMessage, isPending, isFetching, refetch } = useReport('products', params);
  const detail = useReport(
    'products',
    { ...base, productId: selected?.productId, pageSize: 1 },
    { enabled: !!selected?.productId },
  );

  // a new search, sort or range starts at page 1
  const resetTo = (fn) => (...args) => {
    setPage(1);
    fn(...args);
  };
  const onSort = resetTo((key) =>
    setSort((s) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' })),
  );

  const ranked = (list) => (list || []).map((r, i) => ({ ...r, rank: i + 1 }));
  const top = useMemo(() => ranked(data?.top), [data?.top]);
  const bottom = useMemo(() => ranked(data?.bottom), [data?.bottom]);

  const exportProducts = async () => {
    const all = await fetchAllPages((p, size) =>
      fetchReport(axiosSecure, 'products', { ...base, sort: sort.key, dir: sort.dir, q, page: p, pageSize: size }).then(
        (d) => d.products,
      ),
    );
    const d = await fetchReport(axiosSecure, 'products', { ...base, pageSize: 1 });
    const notes = [`Products, ${formatRange(range.from, range.to)} (Bangladesh time)`, `Generated ${d.range.generatedAt}`];
    const productCols = [
      { label: 'Product', value: (r) => r.name },
      { label: 'Units sold', value: (r) => r.units, type: 'number' },
      { label: 'Revenue', value: (r) => r.revenue, type: 'money' },
      { label: 'Orders', value: (r) => r.orders, type: 'number' },
      { label: 'Units ordered', value: (r) => r.orderedUnits, type: 'number' },
      { label: 'Units cancelled/returned', value: (r) => r.removedUnits, type: 'number' },
      { label: 'Cancelled/returned rate', value: (r) => r.removedRate, type: 'percent' },
      { label: 'Old lines without a saved original', value: (r) => r.linesWithoutOriginal, type: 'number' },
    ];
    await downloadWorkbook(exportFileName('products', range), [
      {
        name: 'All products',
        notes: [
          ...notes,
          q ? `Search: "${q}"` : '',
          all.truncated ? `First ${all.rows.length} of ${all.total} products only.` : '',
        ],
        columns: productCols,
        rows: all.rows,
      },
      { name: 'Top 20', notes, columns: productCols, rows: d.top },
      { name: 'Bottom 20', notes, columns: productCols, rows: d.bottom },
      {
        name: 'Colours',
        notes,
        columns: [
          { label: 'Colour', value: (r) => r.name },
          { label: 'Units sold', value: (r) => r.units, type: 'number' },
          { label: 'Revenue', value: (r) => r.revenue, type: 'money' },
        ],
        rows: d.byColour,
      },
      {
        name: 'Sizes',
        notes,
        columns: [
          { label: 'Size', value: (r) => r.name },
          { label: 'Units sold', value: (r) => r.units, type: 'number' },
          { label: 'Revenue', value: (r) => r.revenue, type: 'money' },
        ],
        rows: d.bySize,
      },
    ]);
  };

  return (
    <>
      <DateRangeBar
        value={range}
        onChange={resetTo(setRange)}
        onRefresh={() => refetch()}
        isFetching={isFetching}
        actions={<ExportButton onExport={exportProducts} disabled={!data} />}
      />

      {errorMessage && <ReportError message={errorMessage} onRetry={() => refetch()} />}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div>
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Top 20 sellers</h2>
          <ReportTable loading={isPending} rows={top} rowKey={(r) => r.productId ?? r.name} columns={productColumns(true)} />
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Bottom 20 sellers</h2>
          <ReportTable loading={isPending} rows={bottom} rowKey={(r) => r.productId ?? r.name} columns={productColumns(true)} />
          <ReportNote className="mt-2">
            Of the products that sold at least once in this range. Products with no sales are in the Inventory
            report&apos;s &ldquo;no sale&rdquo; list.
          </ReportNote>
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Colours</h2>
          <ReportTable
            loading={isPending}
            rows={data?.byColour}
            rowKey={(r) => r.name}
            columns={[
              { key: 'name', label: 'Colour', truncate: true },
              { key: 'units', label: 'Units', align: 'right', render: (r) => count(r.units) },
              { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => taka(r.revenue) },
            ]}
          />
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold text-gray-900">Sizes</h2>
          <ReportTable
            loading={isPending}
            rows={data?.bySize}
            rowKey={(r) => r.name}
            columns={[
              { key: 'name', label: 'Size', truncate: true },
              { key: 'units', label: 'Units', align: 'right', render: (r) => count(r.units) },
              { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => taka(r.revenue) },
            ]}
          />
        </div>
      </div>

      <h2 className="mb-3 mt-8 text-sm font-semibold text-gray-900">All products</h2>
      <ReportTable
        loading={isPending || (isFetching && !data?.products?.items?.length)}
        rows={data?.products?.items}
        rowKey={(r) => r.productId ?? r.name}
        itemLabel="products"
        toolbar={
          <>
            <SearchInput value={search} onValueChange={(v) => { setPage(1); setSearch(v); }} placeholder="Search products..." />
            <span className="text-xs text-gray-500">Click a product for its colours and sizes.</span>
          </>
        }
        sort={sort}
        onSort={onSort}
        paging={data?.products}
        onPageChange={setPage}
        onPageSizeChange={resetTo(setPageSize)}
        onRowClick={(r) => r.productId && setSelected(r)}
        emptyTitle={q ? 'No products match' : 'Nothing sold in this range'}
        columns={[
          { key: 'name', label: 'Product', truncate: true, sortKey: 'name' },
          { key: 'units', label: 'Units sold', align: 'right', sortKey: 'units', render: (r) => count(r.units) },
          { key: 'revenue', label: 'Revenue', align: 'right', sortKey: 'revenue', render: (r) => taka(r.revenue) },
          { key: 'orders', label: 'Orders', align: 'right', sortKey: 'orders', render: (r) => count(r.orders) },
          {
            key: 'removed',
            label: 'Cancelled / returned',
            align: 'right',
            sortKey: 'removedRate',
            render: (r) =>
              r.removedRate === null ? (
                <span className="text-gray-400">not recorded</span>
              ) : (
                <span>
                  {count(r.removedUnits)} of {count(r.orderedUnits)}{' '}
                  <Badge tone={r.removedRate >= 0.2 ? 'danger' : r.removedRate > 0 ? 'warning' : 'neutral'}>
                    {percent(r.removedRate)}
                  </Badge>
                </span>
              ),
          },
        ]}
      />
      <ReportNote className="mt-2">
        Units and revenue count orders that weren&apos;t cancelled or returned. &ldquo;Cancelled / returned&rdquo; counts
        units taken off any order placed in the range.
      </ReportNote>

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        size="xl"
        title={selected?.name || ''}
        description={`Colours and sizes, ${formatRange(range.from, range.to)}`}
        footer={
          selected?.slug && canOpen('/admin/edit/product/[id]') ? (
            <Button href={`/admin/edit/product/${encodeURIComponent(selected.slug)}`} size="sm">
              Edit product
            </Button>
          ) : null
        }
      >
        <div>
          {detail.errorMessage ? (
            <ReportError message={detail.errorMessage} />
          ) : (
            <ReportTable
              loading={detail.isPending}
              rows={detail.data?.variants}
              rowKey={(r) => `${r.colour}|${r.size}`}
              emptyTitle="No sales of this product in the range"
              columns={[
                { key: 'colour', label: 'Colour', truncate: true },
                { key: 'size', label: 'Size' },
                { key: 'units', label: 'Units sold', align: 'right', render: (r) => count(r.units) },
                { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => taka(r.revenue) },
                { key: 'removedUnits', label: 'Cancelled / returned', align: 'right', render: (r) => count(r.removedUnits) },
              ]}
            />
          )}
        </div>
      </Modal>
    </>
  );
}

/* ------------------------------------------------------------------ */

const SalesReport = () => {
  const [range, setRange] = useState(() => presetRange('30d'));
  const [tab, setTab] = useState('overview');

  return (
    <AdminPage title="Sales report">
      <PageHeader
        title="Sales report"
        description="Revenue, orders and best sellers. Cancelled and returned orders are not counted as sales."
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'overview', label: 'Overview', icon: <FiBarChart2 /> },
          { value: 'products', label: 'Products', icon: <FiPackage /> },
        ]}
      />
      {tab === 'overview' ? (
        <SalesOverview range={range} setRange={setRange} />
      ) : (
        <ProductsTab range={range} setRange={setRange} />
      )}
    </AdminPage>
  );
};

export default SalesReport;
