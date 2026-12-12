import React from 'react';
import { FiInbox } from 'react-icons/fi';
import {
  Pagination,
  SkeletonRows,
  TBody,
  THead,
  Table,
  TableCard,
  TableEmpty,
  Td,
  Th,
  Tr,
} from '../AdminTable';
import { cx } from '../AdminUI';

/**
 * A report table on the shared admin table pieces.
 *
 * columns: [{ key, label, align, render(row), sortKey, truncate, nowrap }]
 *   - `truncate`: long text (product / customer names) is cut with "…"
 *     and shown whole on hover, so the table never grows sideways.
 *   - `sortKey`: the backend sort name; the header then sorts.
 * sort: { key, dir } and onSort(key) for server-side sorting.
 * paging: the API's { page, pageSize, total, totalPages } plus
 *   onPageChange / onPageSizeChange. Without it every row shows.
 */
export default function ReportTable({
  columns,
  rows,
  rowKey,
  loading = false,
  toolbar,
  sort,
  onSort,
  paging,
  onPageChange,
  onPageSizeChange,
  onRowClick,
  emptyTitle = 'Nothing in this range',
  emptyDescription = 'Try a longer date range.',
  itemLabel = 'rows',
}) {
  const list = rows || [];
  return (
    <TableCard
      toolbar={toolbar}
      footer={
        paging ? (
          <Pagination
            page={paging.page}
            totalPages={paging.totalPages}
            totalItems={paging.total}
            pageSize={paging.pageSize}
            onPageChange={onPageChange}
            pageSizeOptions={onPageSizeChange ? [10, 25, 50, 100] : undefined}
            onPageSizeChange={onPageSizeChange}
            itemLabel={itemLabel}
          />
        ) : undefined
      }
    >
      <Table>
        <THead>
          {columns.map((c) => (
            <Th
              key={c.key}
              align={c.align}
              sortable={!!(c.sortKey && onSort)}
              active={sort?.key === c.sortKey}
              direction={sort?.dir}
              onSort={() => onSort?.(c.sortKey)}
            >
              {c.label}
            </Th>
          ))}
        </THead>
        <TBody>
          {loading && list.length === 0 ? (
            <SkeletonRows rows={5} cols={columns.length} />
          ) : list.length === 0 ? (
            <TableEmpty
              colSpan={columns.length}
              icon={<FiInbox />}
              title={emptyTitle}
              description={emptyDescription}
            />
          ) : (
            list.map((row, i) => (
              <Tr
                key={rowKey ? rowKey(row, i) : i}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((c) => {
                  const content = c.render ? c.render(row) : row[c.key];
                  return (
                    <Td
                      key={c.key}
                      align={c.align}
                      nowrap={c.nowrap ?? c.align === 'right'}
                      className={cx(c.align === 'right' && 'tabular-nums', c.className)}
                    >
                      {c.truncate ? (
                        <span
                          className="block max-w-[14rem] truncate sm:max-w-[20rem]"
                          title={typeof content === 'string' ? content : undefined}
                        >
                          {content}
                        </span>
                      ) : (
                        content
                      )}
                    </Td>
                  );
                })}
              </Tr>
            ))
          )}
        </TBody>
      </Table>
    </TableCard>
  );
}
