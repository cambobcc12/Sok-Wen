import React, { useMemo } from 'react';
import { BarChart3, CheckCircle2, Clock, DollarSign, Download, TrendingUp } from 'lucide-react';
import { formatUsd } from '../utils/storeLogic';
import {
  computeAdminAnalytics,
  ordersToCsv,
  type AnalyticsOrderInput,
} from '../utils/platformAnalytics';

interface AdminAnalyticsCardProps {
  orders: AnalyticsOrderInput[];
  isKm: boolean;
}


export const AdminAnalyticsCard: React.FC<AdminAnalyticsCardProps> = ({ orders, isKm }) => {
  const summary = useMemo(() => computeAdminAnalytics(orders), [orders]);

  const handleExportCsv = () => {
    const csv = ordersToCsv(orders);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateTag = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `sakura-orders-${dateTag}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-[26px] border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#2E2E3E] dark:bg-[#16161E]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#0052CC] dark:bg-[#111C2D] dark:text-[#60A5FA]">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-extrabold text-[#0F172A] sm:text-lg dark:text-zinc-100">
              {isKm ? 'របាយការណ៍លក់ & ទិន្នន័យពិត' : 'Sales Analytics Overview'}
            </h2>
            <p className="text-[11px] text-[#475569] sm:text-xs dark:text-zinc-400">
              {isKm
                ? 'គណនាដោយផ្ទាល់ពីបញ្ជីការបញ្ជាទិញជាក់ស្តែងទាំងអស់'
                : 'Live totals computed directly from recorded orders'}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={orders.length === 0}
          onClick={handleExportCsv}
          className="btn-hd-secondary inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold text-[#0F172A] disabled:cursor-not-allowed disabled:opacity-50 dark:text-zinc-100"
        >
          <Download className="h-3.5 w-3.5 text-[#0052CC] dark:text-[#60A5FA]" />
          <span>{isKm ? 'ទាញយក Excel (CSV)' : 'Export CSV'}</span>
        </button>
      </div>

      {/* KPI Metrics Grid */}
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#1E151D]">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#9D174D] dark:text-[#60A5FA]">
            <DollarSign className="h-3.5 w-3.5" />
            <span>{isKm ? 'ចំណូលសរុប' : 'Total Revenue'}</span>
          </div>
          <div className="mt-1 font-display text-xl font-black tabular-nums text-[#0F172A] dark:text-white">
            {formatUsd(summary.totalRevenueUsd)}
          </div>
          <div className="mt-0.5 text-[10.5px] font-medium text-[#475569] dark:text-zinc-400">
            {isKm ? `${summary.totalOrdersCount} ការបញ្ជាទិញ` : `${summary.totalOrdersCount} total orders`}
          </div>
        </div>

        <div className="rounded-2xl border border-[#BAE6FD] bg-[#F4FBFF] p-3.5 dark:border-[#1E4761] dark:bg-[#121E29]">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0369A1] dark:text-[#38BDF8]">
            <TrendingUp className="h-3.5 w-3.5" />
            <span>{isKm ? 'លក់បានថ្ងៃនេះ' : "Today's Sales"}</span>
          </div>
          <div className="mt-1 font-display text-xl font-black tabular-nums text-[#0C4A6E] dark:text-white">
            {formatUsd(summary.todayRevenueUsd)}
          </div>
          <div className="mt-0.5 text-[10.5px] font-medium text-[#0369A1]/80 dark:text-zinc-400">
            {isKm ? `${summary.todayOrdersCount} ការទិញថ្ងៃនេះ` : `${summary.todayOrdersCount} orders today`}
          </div>
        </div>

        <div className="rounded-2xl border border-[#BBF7D0] bg-[#F2FDF6] p-3.5 dark:border-[#1E4D33] dark:bg-[#122119]">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#15803D] dark:text-[#4ADE80]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{isKm ? 'បានបញ្ចប់' : 'Completed'}</span>
          </div>
          <div className="mt-1 font-display text-xl font-black tabular-nums text-[#14532D] dark:text-white">
            {summary.completedCount}
          </div>
          <div className="mt-0.5 text-[10.5px] font-medium text-[#15803D]/80 dark:text-zinc-400">
            {isKm ? `អត្រាជោគជ័យ ${summary.completionRatePercent}%` : `${summary.completionRatePercent}% completion`}
          </div>
        </div>

        <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFDF2] p-3.5 dark:border-[#5C4618] dark:bg-[#211C12]">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#B45309] dark:text-[#FBBF24]">
            <Clock className="h-3.5 w-3.5" />
            <span>{isKm ? 'កំពុងរង់ចាំ / មធ្យម' : 'Active / Avg'}</span>
          </div>
          <div className="mt-1 font-display text-xl font-black tabular-nums text-[#78350F] dark:text-white">
            {summary.activePendingCount}
          </div>
          <div className="mt-0.5 text-[10.5px] font-medium text-[#B45309]/80 dark:text-zinc-400">
            {isKm
              ? `មធ្យម ${formatUsd(summary.averageOrderUsd)} / ការទិញ`
              : `Avg ${formatUsd(summary.averageOrderUsd)} / order`}
          </div>
        </div>
      </div>

      {/* Top Selling Products Bar List */}
      {summary.topProducts.length > 0 && (
        <div className="mt-5 border-t border-[#E5E7EB] pt-4 dark:border-[#2A2A38]">
          <h3 className="font-display text-xs font-extrabold tracking-wide text-[#475569] uppercase dark:text-zinc-400">
            {isKm ? 'ទំនិញលក់ដាច់បំផុត (Top 5)' : 'Top Selling Products'}
          </h3>
          <div className="mt-3 space-y-2.5">
            {summary.topProducts.map((item, idx) => (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-bold text-[#0F172A] dark:text-zinc-100">
                    <span className="mr-1.5 font-mono text-[11px] text-[#0052CC] dark:text-[#60A5FA]">
                      #{idx + 1}
                    </span>
                    {item.title}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-[#334155] dark:text-zinc-300">
                    {formatUsd(item.revenueUsd)} · {item.ordersCount}{' '}
                    {isKm ? 'ការទិញ' : item.ordersCount === 1 ? 'order' : 'orders'}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#F7E6EE] dark:bg-[#272736]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0066FF] to-[#0052CC] transition-all duration-300"
                    style={{ width: `${Math.max(4, item.sharePercent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
