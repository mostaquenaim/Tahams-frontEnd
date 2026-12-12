import React, { useState } from 'react';
import { FiAlertTriangle, FiBox, FiPackage } from 'react-icons/fi';
import {
  AdminPage,
  Badge,
  Input,
  PageHeader,
  SearchInput,
  StatCard,
  StatGrid,
} from '../../../../components/Admin';
import {
  DateRangeBar,
  ExportButton,
  ReportError,
  ReportNote,
  ReportTable,
  Segmented,
  bdDateTime,
  count,
  downloadWorkbook,
  exportFileName,
  fetchAllPages,
  percent,
  useDebounced,
} from '../../../../components/Admin/Reports';
import useReport, { fetchReport } from '../../../../Hooks/useReport';
import useAxiosSecure from '../../../../Hooks/useAxiosSecure';
import { formatRange, presetRange } from '../../../../utils/reportRange';

const LIST_LABELS = { all: 'All', low: 'Low stock', out: 'Out of stock', dead: 'No recent sale' };

/** A whole number in [min, max] typed into a box, or the fallback. */
const settingValue = (text, fallback, min, max) => {
  const n = Number(text);
  return /^\d+$/.test(String(text)) && n >= min && n <= max ? n : fallback;
};

const InventoryReport = () => {
  const axiosSecure = useAxiosSecure();
  const [range, setRangeState] = useState(() => presetRange('30d'));
  const [list, setList] = useState('all');
  const [lowText, setLowText] = useState('5');
  const [deadText, setDeadText] = useState('30');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ key: 'stock', dir: 'asc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const lowStock = useDebounced(settingValue(lowText, 5, 0, 100000), 400);
  const deadDays = useDebounced(settingValue(deadText, 30, 1, 730), 400);
  const q = useDebounced(search.trim());

  const base = { from: range.from, to: range.to, lowStock, deadDays, list, q };
  const params = { ...base, sort: sort.key, dir: sort.dir, page, pageSize };
  const { data, errorMessage, isPending, isFetching, refetch } = useReport('inventory', params);
  const k = data?.kpis;

  const firstPage = (fn) => (...args) => {
    setPage(1);
    fn(...args);
  };
  const onSort = firstPage((key) =>
    setSort((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' })),
  );

  const exportInventory = async () => {
    const all = await fetchAllPages((p, size) =>
      fetchReport(axiosSecure, 'inventory', { ...base, sort: sort.key, dir: sort.dir, page: p, pageSize: size }).then(
        (d) => d.rows,
      ),
    );
    const d = await fetchReport(axiosSecure, 'inventory', { ...base, pageSize: 1 });
    const notes = [
      `Inventory: ${LIST_LABELS[list]}. Sales from ${formatRange(range.from, range.to)} (Bangladesh time)`,
      `Low stock = ${lowStock} or fewer. No recent sale = none in the last ${deadDays} days.`,
      `Generated ${d.range.generatedAt}`,
      q ? `Search: "${q}"` : '',
      all.truncated ? `First ${all.rows.length} of ${all.total} rows only.` : '',
    ];
    await downloadWorkbook(exportFileName('inventory', range), [
      {
        name: 'Stock',
        notes,
        columns: [
          { label: 'Product', value: (r) => r.product },
          { label: 'Colour', value: (r) => r.colour },
          { label: 'Size', value: (r) => r.size },
          { label: 'In stock', value: (r) => r.stock, type: 'number' },
          { label: 'Sold in range', value: (r) => r.sold, type: 'number' },
          { label: 'Sell-through', value: (r) => r.sellThrough, type: 'percent' },
          { label: 'Days of stock left', value: (r) => r.daysLeft, type: 'decimal' },
          { label: 'Last sold (BD time)', value: (r) => r.lastSoldAt },
          { label: 'Published', value: (r) => (r.publishable ? 'Yes' : 'No') },
        ],
        rows: all.rows,
      },
      {
        name: 'Summary',
        notes,
        columns: [
          { label: 'Measure', value: (r) => r[0] },
          { label: 'Value', value: (r) => r[1], type: 'number' },
        ],
        rows: [
          ['Products', d.kpis.products],
          ['Colour / size variants', d.kpis.variants],
          ['Units in stock', d.kpis.unitsInStock],
          ['Low stock variants', d.kpis.lowStock],
          ['Out of stock variants', d.kpis.outOfStock],
          ['Variants with no recent sale', d.kpis.deadStock],
          ['Units sold in range', d.kpis.unitsSold],
          ['Units sold that are not linked to a colour/size', d.kpis.unmatchedUnitsSold],
        ],
      },
    ]);
  };

  return (
    <AdminPage title="Inventory report">
      <PageHeader
        title="Inventory report"
        description="Stock by product, colour and size, and how fast it sells. Stock is as of now; sales are for the chosen dates."
      />
      <DateRangeBar
        value={range}
        onChange={firstPage(setRangeState)}
        onRefresh={() => refetch()}
        isFetching={isFetching}
        actions={<ExportButton onExport={exportInventory} disabled={!data} />}
      />

      {errorMessage && <ReportError message={errorMessage} onRetry={() => refetch()} />}

      <StatGrid cols={3}>
        <StatCard
          label="Units in stock"
          value={k ? count(k.unitsInStock) : '…'}
          hint={k ? `${count(k.variants)} colour/size variants of ${count(k.products)} products` : undefined}
          icon={<FiBox />}
          tone="info"
        />
        <StatCard
          label="Sold in range"
          value={k ? count(k.unitsSold) : '…'}
          hint={k?.unmatchedUnitsSold ? `+ ${count(k.unmatchedUnitsSold)} units not linked to a colour/size` : undefined}
          icon={<FiPackage />}
          tone="success"
        />
        <StatCard
          label="Low / out of stock"
          value={k ? `${count(k.lowStock)} / ${count(k.outOfStock)}` : '…'}
          hint={`Low = ${lowStock} or fewer`}
          icon={<FiAlertTriangle />}
          tone="warning"
        />
      </StatGrid>

      <ReportTable
        loading={isPending || (isFetching && !data?.rows?.items?.length)}
        rows={data?.rows?.items}
        rowKey={(r) => r.variantId}
        itemLabel="variants"
        toolbar={
          <>
            <Segmented
              label="Show"
              value={list}
              onChange={firstPage(setList)}
              options={[
                { value: 'all', label: LIST_LABELS.all, count: k?.variants },
                { value: 'low', label: LIST_LABELS.low, count: k?.lowStock },
                { value: 'out', label: LIST_LABELS.out, count: k?.outOfStock },
                { value: 'dead', label: LIST_LABELS.dead, count: k?.deadStock },
              ]}
            />
            <SearchInput value={search} onValueChange={firstPage(setSearch)} placeholder="Search products..." />
            <label className="flex items-center gap-2 text-xs text-gray-600">
              Low at
              <Input
                size="sm"
                type="number"
                min={0}
                value={lowText}
                onChange={firstPage((e) => setLowText(e.target.value))}
                className="w-16"
                aria-label="Low stock at or below"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-gray-600">
              No sale in
              <Input
                size="sm"
                type="number"
                min={1}
                value={deadText}
                onChange={firstPage((e) => setDeadText(e.target.value))}
                className="w-16"
                aria-label="No sale in this many days"
              />
              days
            </label>
          </>
        }
        sort={sort}
        onSort={onSort}
        paging={data?.rows}
        onPageChange={setPage}
        onPageSizeChange={firstPage(setPageSize)}
        emptyTitle={list === 'all' ? 'No stock found' : `Nothing under "${LIST_LABELS[list]}"`}
        emptyDescription={q ? 'No product matches the search.' : 'Good news, or try another filter.'}
        columns={[
          {
            key: 'product',
            label: 'Product',
            sortKey: 'name',
            truncate: true,
            render: (r) => r.product,
          },
          { key: 'colour', label: 'Colour', truncate: true },
          { key: 'size', label: 'Size', nowrap: true },
          {
            key: 'stock',
            label: 'In stock',
            align: 'right',
            sortKey: 'stock',
            render: (r) =>
              r.stock <= 0 ? (
                <Badge tone="danger">Out</Badge>
              ) : r.stock <= lowStock ? (
                <Badge tone="warning">{count(r.stock)}</Badge>
              ) : (
                count(r.stock)
              ),
          },
          { key: 'sold', label: 'Sold', align: 'right', sortKey: 'sold', render: (r) => count(r.sold) },
          { key: 'sellThrough', label: 'Sell-through', align: 'right', sortKey: 'sellThrough', render: (r) => percent(r.sellThrough) },
          {
            key: 'daysLeft',
            label: 'Days left',
            align: 'right',
            sortKey: 'daysLeft',
            render: (r) => (r.daysLeft === null ? <span className="text-gray-400">no sales</span> : count(r.daysLeft)),
          },
          {
            key: 'lastSoldAt',
            label: 'Last sold',
            sortKey: 'lastSold',
            nowrap: true,
            render: (r) => (r.lastSoldAt ? bdDateTime(r.lastSoldAt) : <span className="text-gray-400">not in 2 years</span>),
          },
        ]}
      />
      <div className="mt-2 space-y-1">
        <ReportNote>
          Sell-through = sold ÷ (sold + in stock). Days left = stock ÷ the average daily sales in the chosen dates.
          Removed colours and sizes, and products merged into another, are not listed.
        </ReportNote>
        {k?.unmatchedUnitsSold > 0 && (
          <ReportNote>
            {count(k.unmatchedUnitsSold)} unit(s) sold in this range aren&apos;t linked to a colour and size (older
            orders), so they aren&apos;t in any row&apos;s &ldquo;Sold&rdquo;.
          </ReportNote>
        )}
      </div>
    </AdminPage>
  );
};

export default InventoryReport;
