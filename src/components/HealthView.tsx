import React, { useMemo, useState } from 'react';
import { addDays, format, isSameDay, subDays } from 'date-fns';
import {
  Activity,
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Dumbbell,
  HeartPulse,
  Minus,
  MoonStar,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DailyHealthLog, LIMITS, MoodRating, WorkoutLog } from '../types';
import { createDefaultHealthLog } from '../lib/dataService';
import { dateKey } from '../lib/streaks';

interface HealthViewProps {
  healthLogs: DailyHealthLog[];
  workoutLogs: WorkoutLog[];
  resolvedDark: boolean;
  onSaveHealthLog: (log: DailyHealthLog, notifyMessage?: string) => Promise<void>;
}

type TrendMetric = 'sleep' | 'water' | 'steps' | 'active';

const HEALTH_COVER = '/src/assets/images/health_wellness_cover_1798528349587.jpg';

const SLEEP_LABELS: Record<MoodRating, string> = {
  1: 'Rough',
  2: 'Light',
  3: 'Okay',
  4: 'Good',
  5: 'Rested',
};

const MOOD_LABELS: Record<MoodRating, string> = {
  1: 'Low',
  2: 'Meh',
  3: 'Steady',
  4: 'Good',
  5: 'Great',
};

const ENERGY_LABELS: Record<MoodRating, string> = {
  1: 'Drained',
  2: 'Tired',
  3: 'Normal',
  4: 'Sharp',
  5: 'Charged',
};

const STRESS_LABELS: Record<MoodRating, string> = {
  1: 'Calm',
  2: 'Easy',
  3: 'Moderate',
  4: 'Tense',
  5: 'High',
};

function computeWellnessScore(log: DailyHealthLog): number {
  const sleepPct = Math.min(1, log.sleepHours / 8);
  const waterPct = Math.min(1, log.waterMl / Math.max(500, log.waterGoalMl));
  const stepsPct = Math.min(1, log.steps / Math.max(1000, log.stepsGoal));
  const activePct = Math.min(1, log.activeMinutes / Math.max(10, log.activeMinutesGoal));
  const activityPct = Math.max(stepsPct, activePct, (stepsPct + activePct) / 2);
  const checkInPct = log.checkInDone ? 1 : 0;
  return Math.round((sleepPct * 0.25 + waterPct * 0.25 + activityPct * 0.25 + checkInPct * 0.25) * 100);
}

export const HealthView: React.FC<HealthViewProps> = ({
  healthLogs,
  workoutLogs,
  resolvedDark,
  onSaveHealthLog,
}) => {
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('water');
  const [coverFailed, setCoverFailed] = useState(false);

  const selectedKey = dateKey(selectedDate);
  const isToday = isSameDay(selectedDate, new Date());

  const currentLog = useMemo(() => {
    const found = healthLogs.find((h) => h.date === selectedKey);
    return found ?? createDefaultHealthLog(selectedKey);
  }, [healthLogs, selectedKey]);

  const todaysWorkouts = useMemo(
    () => workoutLogs.filter((wl) => wl.date === selectedKey),
    [workoutLogs, selectedKey]
  );

  const workoutMinutesToday = todaysWorkouts.reduce((sum, w) => sum + w.durationMinutes, 0);
  const effectiveActiveMinutes = Math.max(currentLog.activeMinutes, workoutMinutesToday);

  const wellnessScore = computeWellnessScore({
    ...currentLog,
    activeMinutes: effectiveActiveMinutes,
  });

  const sleepPct = Math.min(100, Math.round((currentLog.sleepHours / 8) * 100));
  const waterPct = Math.min(100, Math.round((currentLog.waterMl / Math.max(500, currentLog.waterGoalMl)) * 100));
  const stepsPct = Math.min(100, Math.round((currentLog.steps / Math.max(1000, currentLog.stepsGoal)) * 100));
  const activePct = Math.min(
    100,
    Math.round((effectiveActiveMinutes / Math.max(10, currentLog.activeMinutesGoal)) * 100)
  );
  const glassesCount = Math.round((currentLog.waterMl / 250) * 10) / 10;

  const updateField = (patch: Partial<DailyHealthLog>, notifyMessage?: string) => {
    void onSaveHealthLog({ ...currentLog, ...patch, date: selectedKey }, notifyMessage);
  };

  // 7-day trend data ending at selectedDate
  const trendData = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = subDays(selectedDate, 6 - i);
      const key = dateKey(d);
      const entry = healthLogs.find((h) => h.date === key);
      const wMins = workoutLogs
        .filter((wl) => wl.date === key)
        .reduce((sum, w) => sum + w.durationMinutes, 0);
      return {
        label: format(d, 'EEE'),
        sleep: entry ? entry.sleepHours : 0,
        water: entry ? Math.round((entry.waterMl / 1000) * 100) / 100 : 0,
        steps: entry ? entry.steps : 0,
        active: Math.max(entry ? entry.activeMinutes : 0, wMins),
      };
    });
  }, [selectedDate, healthLogs, workoutLogs]);

  const trendConfig: Record<TrendMetric, { label: string; unit: string; color: string }> = {
    sleep: { label: 'Sleep', unit: 'hrs', color: resolvedDark ? '#9B6CFF' : '#4F46E5' },
    water: { label: 'Water', unit: 'L', color: resolvedDark ? '#42D9FF' : '#0891B2' },
    steps: { label: 'Steps', unit: 'steps', color: resolvedDark ? '#46D6A0' : '#059669' },
    active: { label: 'Active min', unit: 'min', color: resolvedDark ? '#FFBD69' : '#D97706' },
  };

  const ringRadius = 28;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference - (wellnessScore / 100) * ringCircumference;

  return (
    <div className="space-y-7">
      {/* Editorial Dark Wellness Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-[#E4E7E4] dark:border-[#242D47] h-48 sm:h-52 bg-[#090B14]">
        {!coverFailed ? (
          <img
            src={HEALTH_COVER}
            alt="Glass carafe of cold water and ceramic mug on dark slate stone"
            referrerPolicy="no-referrer"
            onError={() => setCoverFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#090B14] via-[#090B14] to-[#1E1736]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090B14]/90 via-[#090B14]/45 to-transparent flex flex-col justify-end p-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Daily health</h2>
              <p className="mt-1 text-sm text-white/80 max-w-lg">
                Track sleep, hydration, daily movement, and how you feel — all in one wellness
                overview.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0 bg-[#0E1322]/75 backdrop-blur-md border border-white/15 rounded-xl px-4 py-2.5">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-white/70">Wellness score</p>
                <p className="font-mono text-xl font-bold tabular-nums text-[#46D6A0]">
                  {wellnessScore}%
                </p>
              </div>
              <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="5"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="#46D6A0"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  transform="rotate(-90 32 32)"
                  className="transition-all duration-300"
                />
                <text
                  x="32"
                  y="36"
                  textAnchor="middle"
                  className="fill-white font-mono text-[11px] font-semibold"
                >
                  {wellnessScore}
                </text>
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Date Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E4E7E4] dark:border-[#242D47]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => subDays(d, 1))}
            aria-label="Previous day"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#E4E7E4] dark:border-[#242D47] text-[#5A625D] dark:text-[#9EA7C7] hover:bg-white dark:hover:bg-[#121727]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF] min-w-[170px] text-center">
            {isToday ? `Today · ${format(selectedDate, 'MMM d')}` : format(selectedDate, 'EEE, MMM d, yyyy')}
          </span>
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDays(d, 1))}
            aria-label="Next day"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#E4E7E4] dark:border-[#242D47] text-[#5A625D] dark:text-[#9EA7C7] hover:bg-white dark:hover:bg-[#121727]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedKey}
            onChange={(e) => {
              const [y, m, d] = e.target.value.split('-').map(Number);
              if (y && m && d) setSelectedDate(new Date(y, m - 1, d));
            }}
            aria-label="Jump to date"
            className="min-h-[40px] px-3 rounded-lg bg-white dark:bg-[#121727] border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
          />
          {!isToday && (
            <button
              type="button"
              onClick={() => setSelectedDate(new Date())}
              className="min-h-[40px] px-3 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] whitespace-nowrap"
            >
              Today
            </button>
          )}
        </div>
      </div>

      {/* Daily Wellness Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7]">Sleep</span>
            <MoonStar className="w-4 h-4 text-[#4F46E5] dark:text-[#9B6CFF]" />
          </div>
          <p className="font-mono text-2xl font-bold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
            {currentLog.sleepHours > 0 ? currentLog.sleepHours.toFixed(1) : '—'}
            <span className="ml-1 text-xs font-sans font-normal text-[#5A625D] dark:text-[#9EA7C7]">
              hrs
            </span>
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[#4F46E5] dark:text-[#9B6CFF]">
            {sleepPct}% of 8h · {SLEEP_LABELS[currentLog.sleepQuality]}
          </p>
        </div>

        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7]">Hydration</span>
            <Droplets className="w-4 h-4 text-[#0891B2] dark:text-[#42D9FF]" />
          </div>
          <p className="font-mono text-2xl font-bold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
            {(currentLog.waterMl / 1000).toFixed(2)}
            <span className="ml-1 text-xs font-sans font-normal text-[#5A625D] dark:text-[#9EA7C7]">
              L
            </span>
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[#0891B2] dark:text-[#42D9FF]">
            {waterPct}% · {glassesCount} glasses
          </p>
        </div>

        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7]">Movement</span>
            <Activity className="w-4 h-4 text-[#059669] dark:text-[#9B6CFF]" />
          </div>
          <p className="font-mono text-2xl font-bold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
            {currentLog.steps.toLocaleString()}
            <span className="ml-1 text-xs font-sans font-normal text-[#5A625D] dark:text-[#9EA7C7]">
              steps
            </span>
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[#059669] dark:text-[#9B6CFF]">
            {effectiveActiveMinutes} active min
          </p>
        </div>

        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7]">Check-in</span>
            <HeartPulse className="w-4 h-4 text-[#D97706] dark:text-[#FFBD69]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#141916] dark:text-[#F4F5FF]">
            {currentLog.checkInDone ? MOOD_LABELS[currentLog.mood] : 'Pending'}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[#D97706] dark:text-[#FFBD69]">
            Energy {currentLog.energy}/5 · Stress {currentLog.stress}/5
          </p>
        </div>
      </div>

      {/* Main 2x2 Tracking Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Water Intake Tracking */}
        <section className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Droplets className="w-5 h-5 text-[#0891B2] dark:text-[#42D9FF]" />
              <div>
                <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                  Water intake
                </h3>
                <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                  Goal: <span className="font-mono tabular-nums">{currentLog.waterGoalMl} ml</span> ({Math.round(currentLog.waterGoalMl / 250)} glasses)
                </p>
              </div>
            </div>
            <span className="font-mono text-lg font-bold tabular-nums text-[#0891B2] dark:text-[#42D9FF]">
              {waterPct}%
            </span>
          </div>

          <div className="space-y-2">
            <div className="h-3 rounded-full bg-[#E8F4F7] dark:bg-[#0D2230] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#42D9FF] dark:bg-[#42D9FF] transition-all duration-300"
                style={{ width: `${waterPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
              <span>{currentLog.waterMl} ml logged</span>
              <span>{Math.max(0, currentLog.waterGoalMl - currentLog.waterMl)} ml left</span>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {[250, 500, 750].map((amount) => (
              <button
                key={amount}
                type="button"
                onClick={() =>
                  updateField(
                    { waterMl: Math.min(20000, currentLog.waterMl + amount) },
                    `Added ${amount} ml of water.`
                  )
                }
                className="min-h-[42px] px-2 rounded-lg bg-[#ECFEFF] dark:bg-[#0E2436] border border-[#A5F3FC] dark:border-[#1F5C78] text-xs font-mono font-semibold text-[#0E7490] dark:text-[#8CE7FF] hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                +{amount} ml
              </button>
            ))}
            <button
              type="button"
              onClick={() => updateField({ waterMl: Math.max(0, currentLog.waterMl - 250) })}
              aria-label="Subtract 250 ml"
              className="min-h-[42px] px-2 rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs font-mono text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#F2F4F2] dark:hover:bg-[#1B2236] inline-flex items-center justify-center gap-1"
            >
              <Minus className="w-3.5 h-3.5" /> 250
            </button>
            <button
              type="button"
              onClick={() => updateField({ waterMl: 0 })}
              aria-label="Reset water intake"
              className="min-h-[42px] px-2 rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#F2F4F2] dark:hover:bg-[#1B2236] inline-flex items-center justify-center"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#ECEFEC] dark:border-[#202840]">
            <label className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">
              Daily goal (ml)
            </label>
            <input
              type="number"
              min={500}
              max={10000}
              step={250}
              value={currentLog.waterGoalMl}
              onChange={(e) => updateField({ waterGoalMl: Number(e.target.value) || 2500 })}
              className="w-28 min-h-[38px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-right text-[#141916] dark:text-[#F4F5FF]"
            />
          </div>
        </section>

        {/* Sleep Tracking */}
        <section className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <MoonStar className="w-5 h-5 text-[#4F46E5] dark:text-[#9B6CFF]" />
              <div>
                <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                  Sleep tracking
                </h3>
                <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Target: 8.0 hours restful sleep</p>
              </div>
            </div>
            <span className="font-mono text-lg font-bold tabular-nums text-[#4F46E5] dark:text-[#9B6CFF]">
              {currentLog.sleepHours.toFixed(1)}h
            </span>
          </div>

          <div className="space-y-2">
            <div className="h-3 rounded-full bg-[#EEF2FF] dark:bg-[#1D1736] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#9B6CFF] dark:bg-[#9B6CFF] transition-all duration-300"
                style={{ width: `${sleepPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Hours slept
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => updateField({ sleepHours: Math.max(0, currentLog.sleepHours - 0.5) })}
                  aria-label="Decrease sleep by 0.5 hours"
                  className="min-h-[40px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7]"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min={0}
                  max={24}
                  step={0.5}
                  value={currentLog.sleepHours}
                  onChange={(e) => updateField({ sleepHours: Number(e.target.value) || 0 })}
                  className="w-full min-h-[40px] px-2 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-center text-[#141916] dark:text-[#F4F5FF]"
                />
                <button
                  type="button"
                  onClick={() => updateField({ sleepHours: Math.min(24, currentLog.sleepHours + 0.5) })}
                  aria-label="Increase sleep by 0.5 hours"
                  className="min-h-[40px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7]"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">Bedtime</label>
              <input
                type="time"
                value={currentLog.bedTime}
                onChange={(e) => updateField({ bedTime: e.target.value })}
                className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1">Wake time</label>
              <input
                type="time"
                value={currentLog.wakeTime}
                onChange={(e) => updateField({ wakeTime: e.target.value })}
                className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>
          </div>

          <div>
            <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-2">Sleep quality</p>
            <div className="grid grid-cols-5 gap-1.5">
              {([1, 2, 3, 4, 5] as MoodRating[]).map((rating) => {
                const active = currentLog.sleepQuality === rating;
                return (
                  <button
                    key={rating}
                    type="button"
                    onClick={() => updateField({ sleepQuality: rating })}
                    className={`min-h-[38px] px-1 rounded-lg border text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#EEF2FF] dark:bg-[#241B46] border-[#9B6CFF] dark:border-[#9B6CFF] text-[#4338CA] dark:text-[#DAC8FF]'
                        : 'border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#F7F8F7] dark:hover:bg-[#1B2236]'
                    }`}
                  >
                    {SLEEP_LABELS[rating]}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Activity & Movement Tracking */}
        <section className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Activity className="w-5 h-5 text-[#059669] dark:text-[#9B6CFF]" />
              <div>
                <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                  Activity &amp; movement
                </h3>
                <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                  Steps, active minutes, and workouts logged today
                </p>
              </div>
            </div>
            <span className="font-mono text-lg font-bold tabular-nums text-[#059669] dark:text-[#9B6CFF]">
              {Math.max(stepsPct, activePct)}%
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#5A625D] dark:text-[#9EA7C7]">Steps</span>
                <span className="font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]">
                  {currentLog.steps.toLocaleString()} / {currentLog.stepsGoal.toLocaleString()}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#ECFDF5] dark:bg-[#1A1530] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#9B6CFF] dark:bg-[#9B6CFF] transition-all duration-300"
                  style={{ width: `${stepsPct}%` }}
                />
              </div>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={200000}
                  step={100}
                  value={currentLog.steps}
                  onChange={(e) => updateField({ steps: Number(e.target.value) || 0 })}
                  className="flex-1 min-w-0 min-h-[38px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
                <button
                  type="button"
                  onClick={() => updateField({ steps: currentLog.steps + 1000 })}
                  className="min-h-[38px] px-2.5 rounded-lg bg-[#ECFDF5] dark:bg-[#0E2924] border border-[#A7F3D0] dark:border-[#1F634D] text-xs font-mono font-semibold text-[#047857] dark:text-[#84E8C1] whitespace-nowrap"
                >
                  +1k
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#5A625D] dark:text-[#9EA7C7]">Active minutes</span>
                <span className="font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]">
                  {effectiveActiveMinutes} / {currentLog.activeMinutesGoal}m
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#ECFDF5] dark:bg-[#1A1530] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#9B6CFF] dark:bg-[#9B6CFF] transition-all duration-300"
                  style={{ width: `${activePct}%` }}
                />
              </div>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={1440}
                  value={currentLog.activeMinutes}
                  onChange={(e) => updateField({ activeMinutes: Number(e.target.value) || 0 })}
                  className="flex-1 min-w-0 min-h-[38px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
                <button
                  type="button"
                  onClick={() => updateField({ activeMinutes: currentLog.activeMinutes + 15 })}
                  className="min-h-[38px] px-2.5 rounded-lg bg-[#ECFDF5] dark:bg-[#0E2924] border border-[#A7F3D0] dark:border-[#1F634D] text-xs font-mono font-semibold text-[#047857] dark:text-[#84E8C1] whitespace-nowrap"
                >
                  +15m
                </button>
              </div>
            </div>
          </div>

          {todaysWorkouts.length > 0 && (
            <div className="pt-3 border-t border-[#ECEFEC] dark:border-[#202840] space-y-2">
              <p className="text-xs font-medium text-[#059669] dark:text-[#9B6CFF]">
                Synced from Workouts
              </p>
              {todaysWorkouts.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between text-xs text-[#141916] dark:text-[#F4F5FF]"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Dumbbell className="w-3.5 h-3.5 text-[#059669] dark:text-[#9B6CFF] shrink-0" />
                    {w.workoutTitle}
                  </span>
                  <span className="font-mono tabular-nums text-[#5A625D] dark:text-[#9EA7C7] shrink-0">
                    {w.durationMinutes} min
                  </span>
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
              Movement notes
            </label>
            <input
              type="text"
              maxLength={LIMITS.descMax}
              value={currentLog.movementNotes}
              onChange={(e) => updateField({ movementNotes: e.target.value })}
              placeholder="Morning walk, stretching, bike ride..."
              className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
            />
          </div>
        </section>

        {/* Daily Health Check-in */}
        <section className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <HeartPulse className="w-5 h-5 text-[#D97706] dark:text-[#FFBD69]" />
              <div>
                <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                  Daily health check-in
                </h3>
                <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                  Notice how your body and mind feel today
                </p>
              </div>
            </div>
            {currentLog.checkInDone && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#059669] dark:text-[#9B6CFF]">
                <Check className="w-4 h-4" strokeWidth={2.5} /> Done
              </span>
            )}
          </div>

          <div className="space-y-3.5">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-[#5A625D] dark:text-[#9EA7C7]">Mood</span>
                <span className="font-medium text-[#D97706] dark:text-[#FFBD69]">
                  {MOOD_LABELS[currentLog.mood]}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {([1, 2, 3, 4, 5] as MoodRating[]).map((rating) => (
                  <button
                    key={rating}
                    type="button"
                    onClick={() => updateField({ mood: rating })}
                    className={`min-h-[36px] rounded-lg border text-xs font-medium transition-colors ${
                      currentLog.mood === rating
                        ? 'bg-[#FFFBEB] dark:bg-[#2B2014] border-[#FFBD69] dark:border-[#FFBD69] text-[#B45309] dark:text-[#FFE4BD]'
                        : 'border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7]'
                    }`}
                  >
                    {rating}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-[#5A625D] dark:text-[#9EA7C7]">Energy</span>
                <span className="font-medium text-[#059669] dark:text-[#9B6CFF]">
                  {ENERGY_LABELS[currentLog.energy]}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {([1, 2, 3, 4, 5] as MoodRating[]).map((rating) => (
                  <button
                    key={rating}
                    type="button"
                    onClick={() => updateField({ energy: rating })}
                    className={`min-h-[36px] rounded-lg border text-xs font-medium transition-colors ${
                      currentLog.energy === rating
                        ? 'bg-[#ECFDF5] dark:bg-[#0E2924] border-[#059669] dark:border-[#46D6A0] text-[#047857] dark:text-[#84E8C1]'
                        : 'border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7]'
                    }`}
                  >
                    {rating}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-[#5A625D] dark:text-[#9EA7C7]">Stress</span>
                <span className="font-medium text-[#DC2626] dark:text-[#F87171]">
                  {STRESS_LABELS[currentLog.stress]}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {([1, 2, 3, 4, 5] as MoodRating[]).map((rating) => (
                  <button
                    key={rating}
                    type="button"
                    onClick={() => updateField({ stress: rating })}
                    className={`min-h-[36px] rounded-lg border text-xs font-medium transition-colors ${
                      currentLog.stress === rating
                        ? 'bg-[#FEF2F2] dark:bg-[#2F1518] border-[#EF4444] dark:border-[#F87171] text-[#B91C1C] dark:text-[#FCA5A5]'
                        : 'border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7]'
                    }`}
                  >
                    {rating}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Quick reflection
              </label>
              <textarea
                rows={2}
                maxLength={LIMITS.notesMax}
                value={currentLog.checkInNotes}
                onChange={(e) => updateField({ checkInNotes: e.target.value })}
                placeholder="How are you feeling physically and mentally today?"
                className="w-full px-3 py-2 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                updateField({ checkInDone: true }, 'Daily health check-in saved.')
              }
              className="w-full min-h-[42px] px-4 rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] text-sm font-semibold hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" strokeWidth={2.5} />
              {currentLog.checkInDone ? 'Update check-in' : 'Save daily check-in'}
            </button>
          </div>
        </section>
      </div>

      {/* 7-Day Wellness Trends */}
      <section className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
              7-day wellness trend
            </h3>
            <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">
              Trailing 7 days ending {format(selectedDate, 'MMM d')}
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-black/[0.05] dark:bg-[#1B2236]/75 backdrop-blur-md overflow-x-auto">
            {(['water', 'sleep', 'steps', 'active'] as TrendMetric[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setTrendMetric(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  trendMetric === m
                    ? 'bg-white dark:bg-[#252E47] text-[#141916] dark:text-[#F4F5FF] shadow-xs'
                    : 'text-[#5A625D] dark:text-[#9EA7C7]'
                }`}
              >
                {trendConfig[m].label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trendData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke={resolvedDark ? '#242D47' : '#E4E7E4'}
              />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: resolvedDark ? '#9EA7C7' : '#5A625D', fontSize: 12 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: resolvedDark ? '#9EA7C7' : '#5A625D', fontSize: 12 }}
              />
              <Tooltip
                cursor={{ fill: resolvedDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)' }}
                contentStyle={{
                  backgroundColor: resolvedDark ? '#0E1322' : '#FFFFFF',
                  borderColor: resolvedDark ? '#2F3B5C' : '#E4E7E4',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: resolvedDark ? '#F4F5FF' : '#141916',
                }}
                formatter={(value) => [
                  `${value ?? 0} ${trendConfig[trendMetric].unit}`,
                  trendConfig[trendMetric].label,
                ]}
              />
              <Bar
                dataKey={trendMetric}
                fill={trendConfig[trendMetric].color}
                radius={[6, 6, 0, 0]}
                maxBarSize={42}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};
