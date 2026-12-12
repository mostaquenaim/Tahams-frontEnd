import React, { useEffect, useState } from 'react';
import { FiCalendar, FiRefreshCw } from 'react-icons/fi';
import { IconButton, Spinner, cx } from '../AdminUI';
import {
  RANGE_PRESETS,
  bdToday,
  presetOf,
  presetRange,
  rangeProblem,
} from '../../../utils/reportRange';

const DATE_INPUT =
  'h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-sm text-gray-900 shadow-sm transition-colors hover:border-gray-300 focus:border-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900/10';

/**
 * Bangladesh date range for a report: quick presets (7 / 30 / 90 days, this
 * month) and a custom from/to. `value` = { from, to } (YYYY-MM-DD, both
 * included). A custom range is only passed up once it is valid, so a
 * half-typed date never fetches. `children` sit at the end (e.g. a
 * "group by" select).
 */
export default function DateRangeBar({ value, onChange, onRefresh, isFetching, actions, children }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const preset = presetOf(value);
  const problem = rangeProblem(draft.from, draft.to);

  const setDraftDate = (key, date) => {
    const next = { ...draft, [key]: date };
    setDraft(next);
    if (!rangeProblem(next.from, next.to)) onChange(next);
  };

  return (
    <div className="mb-6 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Date range"
          className="inline-flex flex-wrap rounded-lg border border-gray-200 bg-gray-50 p-0.5"
        >
          {RANGE_PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={preset === p.key}
              onClick={() => onChange(presetRange(p.key))}
              className={cx(
                'h-8 rounded-md px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/20',
                preset === p.key
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FiCalendar className="hidden h-4 w-4 text-gray-400 sm:block" aria-hidden="true" />
          <label className="sr-only" htmlFor="report-from">From</label>
          <input
            id="report-from"
            type="date"
            value={draft.from}
            max={bdToday()}
            onChange={(e) => setDraftDate('from', e.target.value)}
            className={cx(DATE_INPUT, problem && 'border-red-300')}
          />
          <span className="text-sm text-gray-400">to</span>
          <label className="sr-only" htmlFor="report-to">To</label>
          <input
            id="report-to"
            type="date"
            value={draft.to}
            onChange={(e) => setDraftDate('to', e.target.value)}
            className={cx(DATE_INPUT, problem && 'border-red-300')}
          />
        </div>

        {children}

        <div className="ml-auto flex items-center gap-2">
          {isFetching && <Spinner className="h-4 w-4 text-gray-400" />}
          {onRefresh && (
            <IconButton label="Refresh" icon={<FiRefreshCw />} onClick={onRefresh} />
          )}
          {actions}
        </div>
      </div>
      <p className={cx('mt-2 text-xs', problem ? 'text-red-600' : 'text-gray-500')}>
        {problem || 'Bangladesh time. Both dates are included.'}
      </p>
    </div>
  );
}
