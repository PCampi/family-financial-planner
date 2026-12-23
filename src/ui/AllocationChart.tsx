import { useMemo } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { YearlyAllocationPoint } from '../domain/types';
import { formatAllocationTooltip } from './format';

export interface AllocationChartProps {
  readonly yearlyAllocation: readonly YearlyAllocationPoint[];
}

export function AllocationChart({ yearlyAllocation }: AllocationChartProps) {
  const chartData = useMemo(
    () =>
      yearlyAllocation.map((point) => ({
        year: point.year,
        realisedStocksPct: Math.round(point.realisedStocksWeight * 1000) / 10,
        realisedBondsPct: Math.round(point.realisedBondsWeight * 1000) / 10,
        targetStocksPct: Math.round(point.targetStocksWeight * 1000) / 10,
      })),
    [yearlyAllocation],
  );

  return (
    <div
      data-testid="allocation-chart"
      className="mt-6 rounded-lg border border-slate-200 bg-white p-4 shadow-xs"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-slate-700">
          Portfolio Allocation Over Time — Realised Median vs. Target Allocation
        </h2>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-3 rounded-xs bg-blue-300" />
            Stocks (Realised Median)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-3 rounded-xs bg-teal-200" />
            Bonds (Realised Median)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 border-t-2 border-dashed border-slate-900" />
            Target Stocks %
          </span>
        </div>
      </div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="year" tickFormatter={(year) => `Y${year}`} />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickFormatter={(pct: number) => `${pct}%`}
              width={48}
            />
            <Tooltip formatter={formatAllocationTooltip} />
            <Area
              type="monotone"
              dataKey="realisedStocksPct"
              stackId="allocation"
              name="Stocks (Realised Median)"
              stroke="#2563eb"
              fill="#93c5fd"
              fillOpacity={0.75}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="realisedBondsPct"
              stackId="allocation"
              name="Bonds (Realised Median)"
              stroke="#0d9488"
              fill="#99f6e4"
              fillOpacity={0.65}
              isAnimationActive={false}
            />
            <Line
              type="stepBefore"
              dataKey="targetStocksPct"
              name="Target Allocation (Stocks)"
              stroke="#0f172a"
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
