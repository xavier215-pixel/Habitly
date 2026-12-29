import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Habit, HabitLog, WorkoutLog } from '../types';
import {
  buildDailyTrendSeries,
  buildHeatmapCells,
  buildWeekdayBreakdown,
  computeHabitStreaks,
  computeOverallStreak,
} from '../lib/streaks';

interface AnalyticsViewProps {
  habits: Habit[];
  habitLogs: HabitLog[];
  workoutLogs: WorkoutLog[];
  totalPointsEarned: number;
  resolvedDark: boolean;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  habits,
  habitLogs,
  workoutLogs,
  totalPointsEarned,
  resolvedDark,
}) => {
  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const overall = useMemo(() => computeOverallStreak(habits, habitLogs), [habits, habitLogs]);
  const trend14 = useMemo(
    () => buildDailyTrendSeries(habits, habitLogs, workoutLogs, 14),
    [habits, habitLogs, workoutLogs]
  );
  const heatmap = useMemo(() => buildHeatmapCells(habits, habitLogs, 12), [habits, habitLogs]);
  const weekday = useMemo(() => buildWeekdayBreakdown(habits, habitLogs), [habits, habitLogs]);

  const habitStats = useMemo(
    () =>
      activeHabits
        .map((h) => ({ habit: h, stats: computeHabitStreaks(h, habitLogs) }))
        .sort((a, b) => b.stats.currentStreak - a.stats.currentStreak),
    [activeHabits, habitLogs]
  );

  const axisColor = resolvedDark ? '#8E98B8' : '#656E68';
  const gridColor = resolvedDark ? '#1B2236' : '#ECEFEC';
  const accent = resolvedDark ? '#9B6CFF' : '#1F5E45';
  const tooltipBg = resolvedDark ? '#121727' : '#FFFFFF';
  const tooltipBorder = resolvedDark ? '#2B3554' : '#E4E7E4';

  const levelClasses: Record<number, string> = {
    0: 'bg-black/[0.05] dark:bg-[#1B2236]/75 backdrop-blur-md',
    1: 'bg-[#C4E2D3] dark:bg-[#2C1F52]',
    2: 'bg-[#86C3A6] dark:bg-[#7340E0]',
    3: 'bg-[#469772] dark:bg-[#8452F5]',
    4: 'bg-[#1F5E45] dark:bg-[#9B6CFF]',
  };

  const totalWorkoutMinutes = workoutLogs.reduce((sum, w) => sum + (w.durationMinutes || 0), 0);

  return (
    <div className="space-y-8">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5">
          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Current streak</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
            {overall.currentPerfectStreak}
            <span className="ml-1 text-sm font-sans font-normal text-[#5A625D] dark:text-[#9EA7C7]">
              days
            </span>
          </p>
        </div>
        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5">
          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Best streak</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
            {overall.bestStreak}
            <span className="ml-1 text-sm font-sans font-normal text-[#5A625D] dark:text-[#9EA7C7]">
              days
            </span>
          </p>
        </div>
        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5">
          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">30-day completion</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#1F5E45] dark:text-[#9B6CFF]">
            {overall.rate30d}%
          </p>
        </div>
        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5">
          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Lifetime points</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
            {totalPointsEarned.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6">
          <div className="flex items-baseline justify-between mb-4">
            <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
              14-day completion rate
            </h3>
            <span className="text-xs font-mono tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
              7-day avg: {overall.rate7d}%
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend14} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="habitRateFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={accent} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={accent} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(value) => [`${value ?? 0}%`, 'Completion']}
                />
                <Area
                  type="monotone"
                  dataKey="rate"
                  stroke={accent}
                  strokeWidth={2}
                  fill="url(#habitRateFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6">
          <div className="flex items-baseline justify-between mb-4">
            <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
              By weekday
            </h3>
            <span className="text-xs font-mono tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
              {totalWorkoutMinutes}m trained
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekday} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(value) => [`${value ?? 0}%`, 'Consistency']}
                />
                <Bar dataKey="rate" fill={accent} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 12-week heatmap */}
      <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
            12-week consistency heatmap
          </h3>
          <div className="flex items-center gap-1.5 text-xs text-[#5A625D] dark:text-[#9EA7C7]">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((lvl) => (
              <span key={lvl} className={`w-3 h-3 rounded-[3px] ${levelClasses[lvl]}`} />
            ))}
            <span>More</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <div className="grid grid-flow-col grid-rows-7 gap-1.5 w-fit">
            {heatmap.map((cell) => (
              <div
                key={cell.date}
                title={`${cell.label}: ${cell.completed}/${cell.scheduled} completed`}
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-[3px] ${levelClasses[cell.level]}`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Per-habit streak table */}
      <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] overflow-x-auto">
        <div className="px-5 py-4 border-b border-[#E4E7E4] dark:border-[#242D47]">
          <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
            Habit streaks
          </h3>
        </div>
        {habitStats.length === 0 ? (
          <p className="p-6 text-sm text-[#5A625D] dark:text-[#9EA7C7]">
            Add habits and log completions to build your streak analytics.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-black/[0.06] dark:border-white/[0.08] text-left text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                <th className="px-5 py-3 font-medium">Habit</th>
                <th className="px-5 py-3 font-medium text-right">Current streak</th>
                <th className="px-5 py-3 font-medium text-right">Best streak</th>
                <th className="px-5 py-3 font-medium text-right">30-day rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              {habitStats.map(({ habit, stats }) => (
                <tr key={habit.id} className="hover:bg-[#FAFBF9] dark:hover:bg-[#1B2236]">
                  <td className="px-5 py-3 font-medium text-[#141916] dark:text-[#F4F5FF]">
                    {habit.title}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs tabular-nums text-right text-[#1F5E45] dark:text-[#9B6CFF]">
                    {stats.currentStreak}d
                  </td>
                  <td className="px-5 py-3 font-mono text-xs tabular-nums text-right text-[#5A625D] dark:text-[#9EA7C7]">
                    {stats.longestStreak}d
                  </td>
                  <td className="px-5 py-3 font-mono text-xs tabular-nums text-right text-[#141916] dark:text-[#F4F5FF]">
                    {stats.completionRate30d}% ({stats.completedCount30d}/{stats.scheduledCount30d})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
