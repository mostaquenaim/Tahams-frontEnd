import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { bucketLabel, count, taka } from './format';

// Same look as the dashboard's charts.
const TOOLTIP_STYLE = {
  backgroundColor: '#fff',
  border: '1px solid #e5e7eb',
  borderRadius: '0.5rem',
  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
  fontSize: '0.75rem',
};
const AXIS_TICK = { fill: '#6b7280', fontSize: 12 };

/** metric: 'revenue' (line, ৳) | 'orders' | 'units' (bars). */
export default function TrendChart({ data, groupBy, metric = 'revenue' }) {
  const rows = useMemo(
    () => (data || []).map((r) => ({ ...r, label: bucketLabel(r.bucket, groupBy) })),
    [data, groupBy],
  );
  const isMoney = metric === 'revenue';
  const fmt = isMoney ? taka : count;
  const name = { revenue: 'Revenue', orders: 'Orders', units: 'Units' }[metric];
  const common = (
    <>
      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
      <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} minTickGap={16} />
      <YAxis
        tick={AXIS_TICK}
        axisLine={false}
        tickLine={false}
        allowDecimals={false}
        width={isMoney ? 72 : 40}
        tickFormatter={(v) => (isMoney ? `৳${Number(v).toLocaleString('en-US')}` : v)}
      />
      <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [fmt(v), name]} />
    </>
  );

  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        {isMoney ? (
          <LineChart data={rows}>
            {common}
            <Line
              type="monotone"
              dataKey={metric}
              stroke="#111827"
              strokeWidth={2}
              dot={rows.length <= 45 ? { r: 2.5 } : false}
              activeDot={{ r: 5, stroke: '#111827', strokeWidth: 2 }}
            />
          </LineChart>
        ) : (
          <BarChart data={rows}>
            {common}
            <Bar dataKey={metric} fill="#0284c7" radius={[4, 4, 0, 0]} />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
