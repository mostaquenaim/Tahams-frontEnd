import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FiAlertTriangle, FiDownload, FiInfo } from 'react-icons/fi';
import { Button, cx } from '../AdminUI';
import { useAdminAccess } from '../../../Contexts/AdminAccessContext';
import { P } from '../../../utils/adminAccess';

/** "Export to Excel", shown only to staff with reports:export. The backend
 * still checks every request the export makes. */
export function ExportButton({ onExport, disabled }) {
  const { can } = useAdminAccess();
  const [busy, setBusy] = useState(false);
  if (!can(P.REPORTS_EXPORT)) return null;
  const run = async () => {
    setBusy(true);
    try {
      await onExport();
      toast.success('Excel file downloaded');
    } catch (error) {
      console.error('Report export failed:', error);
      toast.error('Export failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button icon={<FiDownload />} onClick={run} loading={busy} disabled={disabled || busy}>
      Export to Excel
    </Button>
  );
}

export function ReportError({ message, onRetry }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <FiAlertTriangle className="h-4 w-4 shrink-0" />
      <span className="flex-1">{message}</span>
      {onRetry && (
        <Button size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** A quiet explanation under a number or table. */
export function ReportNote({ children, className }) {
  return (
    <p className={cx('flex items-start gap-1.5 text-xs text-gray-500', className)}>
      <FiInfo className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Small segmented switch (chart metric, list filter...). */
export function Segmented({ value, onChange, options, label }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex flex-wrap rounded-lg border border-gray-200 bg-gray-50 p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'h-7 rounded-md px-2.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/20',
            value === o.value ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900',
          )}
        >
          {o.label}
          {o.count !== undefined && (
            <span className="ml-1.5 tabular-nums text-gray-400">{o.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/** `value`, but only after it has stopped changing for `ms` (search boxes). */
export function useDebounced(value, ms = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return settled;
}

/** Block shown while a report has nothing to show yet. */
export function LoadingBlock({ height = 'h-72' }) {
  return <div className={cx('animate-pulse rounded-lg bg-gray-50', height)} />;
}
