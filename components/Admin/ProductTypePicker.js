import { useMemo, useState } from 'react';
import { FiTag } from 'react-icons/fi';
import { Badge, Checkbox, EmptyState, SearchInput, cx } from './AdminUI';

// Searchable checkbox list of product types (sub-sub-categories). Knows
// nothing about what the selection is for: pass the list and a selection
// from Hooks/useMultiSelect.
//
//   <ProductTypePicker items={types} loading={isPending} selection={selection} error={err} />
//
// `renderExtra(item)`: optional, shown at the end of an item's row.

export const productTypePath = (item) =>
  [item.category?.name, item.category?.category?.name]
    .filter(Boolean)
    .join(' · ');

const matches = (item, term) =>
  `${item.name} ${productTypePath(item)}`.toLowerCase().includes(term);

export default function ProductTypePicker({
  items,
  loading = false,
  selection,
  error,
  renderExtra,
}) {
  const [searchTerm, setSearchTerm] = useState('');

  const visible = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return term ? items.filter((item) => matches(item, term)) : items;
  }, [items, searchTerm]);

  const visibleIds = useMemo(() => visible.map((item) => item.id), [visible]);
  const allVisibleSelected = selection.isAllSelected(visibleIds);

  return (
    <div
      className={cx(
        'rounded-lg border bg-white',
        error ? 'border-red-300' : 'border-gray-200',
      )}
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-gray-200 p-3">
        <SearchInput
          value={searchTerm}
          onValueChange={setSearchTerm}
          placeholder="Search product types..."
        />
        <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-gray-700">
          <Checkbox
            checked={allVisibleSelected}
            onChange={() => selection.toggleMany(visibleIds)}
            disabled={visible.length === 0}
          />
          {searchTerm ? 'Select results' : 'Select all'}
        </label>
        <Badge tone={selection.count ? 'info' : 'neutral'}>
          {selection.count} selected
        </Badge>
      </div>

      <div className="max-h-80 overflow-y-auto">
        {loading ? (
          <ul className="divide-y divide-gray-100" aria-busy="true">
            {Array.from({ length: 6 }, (_, index) => (
              <li key={index} className="px-4 py-3">
                <div className="h-3.5 w-48 animate-pulse rounded bg-gray-100" />
              </li>
            ))}
          </ul>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<FiTag />}
            title="No product types found"
            description={
              searchTerm ? 'Try a different search.' : 'Add a product type first.'
            }
          />
        ) : (
          <ul className="divide-y divide-gray-100">
            {visible.map((item) => (
              <li key={item.id}>
                <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-gray-50">
                  <Checkbox
                    checked={selection.isSelected(item.id)}
                    onChange={() => selection.toggle(item.id)}
                  />
                  <span className="font-medium text-gray-900">{item.name}</span>
                  <span className="truncate text-xs text-gray-500">
                    {productTypePath(item)}
                  </span>
                  {renderExtra && <span className="ml-auto shrink-0">{renderExtra(item)}</span>}
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
