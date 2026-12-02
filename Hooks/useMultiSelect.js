import { useCallback, useMemo, useState } from 'react';

// Selection state for a list of ids (checkbox lists, bulk actions). Knows
// nothing about what the ids are.
//
//   const selection = useMultiSelect();
//   selection.toggle(id); selection.toggleMany(visibleIds); selection.clear();
//   selection.isSelected(id); selection.isAllSelected(visibleIds);
const useMultiSelect = (initialIds = []) => {
  const [selectedIds, setSelectedIds] = useState(initialIds);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const isSelected = useCallback((id) => selectedSet.has(id), [selectedSet]);

  const isAllSelected = useCallback(
    (ids) => ids.length > 0 && ids.every((id) => selectedSet.has(id)),
    [selectedSet],
  );

  const toggle = useCallback((id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id],
    );
  }, []);

  // All of `ids` selected -> unselect them; otherwise select the missing
  // ones. Decided on the latest state, not on a render's snapshot.
  const toggleMany = useCallback((ids) => {
    setSelectedIds((prev) => {
      const current = new Set(prev);
      if (ids.length > 0 && ids.every((id) => current.has(id))) {
        const removing = new Set(ids);
        return prev.filter((id) => !removing.has(id));
      }
      ids.forEach((id) => current.add(id));
      return [...current];
    });
  }, []);

  const clear = useCallback(() => setSelectedIds([]), []);

  return useMemo(
    () => ({
      selectedIds,
      count: selectedIds.length,
      isSelected,
      isAllSelected,
      toggle,
      toggleMany,
      clear,
    }),
    [selectedIds, isSelected, isAllSelected, toggle, toggleMany, clear],
  );
};

export default useMultiSelect;
