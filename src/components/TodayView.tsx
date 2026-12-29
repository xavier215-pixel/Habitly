import React, { useMemo, useState } from 'react';
import { addDays, format, isSameDay, subDays } from 'date-fns';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Edit3,
  Plus,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  DAY_LABELS,
  DAY_SHORT,
  HABIT_CATEGORIES,
  Habit,
  HabitCategory,
  HabitLog,
  LIMITS,
  MEAL_SLOTS,
  MealPlanEntry,
  Routine,
  WorkoutLog,
  WorkoutRoutine,
} from '../types';
import { computeHabitStreaks, dateKey, isHabitScheduledOnDate } from '../lib/streaks';
import { ConfirmDialog } from './ConfirmDialog';
import { makeId } from '../lib/dataService';

interface TodayViewProps {
  userId: string;
  habits: Habit[];
  habitLogs: HabitLog[];
  routines: Routine[];
  workouts: WorkoutRoutine[];
  workoutLogs: WorkoutLog[];
  mealPlans?: MealPlanEntry[];
  pointsBalance: number;
  currentStreak: number;
  onToggleHabit: (habit: Habit, dateStr: string, completed: boolean) => Promise<void>;
  onSaveHabit: (habit: Habit) => Promise<void>;
  onDeleteHabit: (habitId: string) => Promise<void>;
  onAddStarterHabits: () => Promise<void>;
  onNavigateTab: (tab: 'workouts' | 'routines' | 'meals' | 'calendar' | 'rewards') => void;
}

const emptyHabitForm = (userId: string): Habit => ({
  id: makeId('habit'),
  ownerId: userId,
  title: '',
  description: '',
  category: 'health',
  frequencyDays: [0, 1, 2, 3, 4, 5, 6],
  reminderTime: '08:00',
  reminderEnabled: true,
  durationMinutes: 15,
  pointsReward: 15,
  color: '#1F5E45',
  routineId: '',
  googleEventId: '',
  archived: false,
});

export const TodayView: React.FC<TodayViewProps> = ({
  userId,
  habits,
  habitLogs,
  routines,
  workouts,
  workoutLogs,
  mealPlans = [],
  pointsBalance,
  currentStreak,
  onToggleHabit,
  onSaveHabit,
  onDeleteHabit,
  onAddStarterHabits,
  onNavigateTab,
}) => {
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [categoryFilter, setCategoryFilter] = useState<HabitCategory | 'all'>('all');
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [isNewHabit, setIsNewHabit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyHabitId, setBusyHabitId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Habit | null>(null);

  const selectedKey = dateKey(selectedDate);
  const dayOfWeek = selectedDate.getDay();

  const weekStrip = useMemo(() => {
    const start = subDays(selectedDate, 3);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [selectedDate]);

  const completedSet = useMemo(() => {
    const set = new Set<string>();
    for (const log of habitLogs) {
      if (log.completed && log.date === selectedKey) {
        set.add(log.habitId);
      }
    }
    return set;
  }, [habitLogs, selectedKey]);

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);

  const scheduledToday = useMemo(
    () =>
      activeHabits
        .filter((h) => isHabitScheduledOnDate(h, selectedDate))
        .filter((h) => categoryFilter === 'all' || h.category === categoryFilter)
        .sort((a, b) => (a.reminderTime || '99:99').localeCompare(b.reminderTime || '99:99')),
    [activeHabits, selectedDate, categoryFilter]
  );

  const allScheduledCount = useMemo(
    () => activeHabits.filter((h) => isHabitScheduledOnDate(h, selectedDate)).length,
    [activeHabits, selectedDate]
  );
  const allCompletedCount = useMemo(
    () =>
      activeHabits.filter(
        (h) => isHabitScheduledOnDate(h, selectedDate) && completedSet.has(h.id)
      ).length,
    [activeHabits, selectedDate, completedSet]
  );
  const completionPct =
    allScheduledCount > 0 ? Math.round((allCompletedCount / allScheduledCount) * 100) : 0;

  const todaysWorkouts = useMemo(
    () => workouts.filter((w) => w.scheduledDays.length === 0 || w.scheduledDays.includes(dayOfWeek)),
    [workouts, dayOfWeek]
  );

  const completedWorkoutIds = useMemo(
    () => new Set(workoutLogs.filter((wl) => wl.date === selectedKey).map((wl) => wl.workoutId)),
    [workoutLogs, selectedKey]
  );

  const todaysRoutines = useMemo(
    () => routines.filter((r) => r.daysOfWeek.length === 0 || r.daysOfWeek.includes(dayOfWeek)),
    [routines, dayOfWeek]
  );

  const todaysMeals = useMemo(() => {
    const order = new Map(MEAL_SLOTS.map((s, i) => [s.value, i]));
    return mealPlans
      .filter((m) => m.date === selectedKey)
      .sort((a, b) => (order.get(a.slot) ?? 9) - (order.get(b.slot) ?? 9));
  }, [mealPlans, selectedKey]);

  const streakByHabit = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of activeHabits) {
      map.set(h.id, computeHabitStreaks(h, habitLogs).currentStreak);
    }
    return map;
  }, [activeHabits, habitLogs]);

  const openNew = () => {
    setIsNewHabit(true);
    setEditingHabit(emptyHabitForm(userId));
  };

  const openEdit = (habit: Habit) => {
    setIsNewHabit(false);
    setEditingHabit({ ...habit, frequencyDays: [...habit.frequencyDays] });
  };

  const handleToggle = async (habit: Habit) => {
    const nextCompleted = !completedSet.has(habit.id);
    setBusyHabitId(habit.id);
    try {
      await onToggleHabit(habit, selectedKey, nextCompleted);
    } finally {
      setBusyHabitId(null);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHabit || !editingHabit.title.trim()) return;
    setSaving(true);
    try {
      await onSaveHabit(editingHabit);
      setEditingHabit(null);
    } finally {
      setSaving(false);
    }
  };

  const toggleDayInForm = (day: number) => {
    if (!editingHabit) return;
    const exists = editingHabit.frequencyDays.includes(day);
    const next = exists
      ? editingHabit.frequencyDays.filter((d) => d !== day)
      : [...editingHabit.frequencyDays, day].sort();
    setEditingHabit({ ...editingHabit, frequencyDays: next });
  };

  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (completionPct / 100) * circumference;

  return (
    <div className="space-y-8">
      {/* Compact stats row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#5A625D] dark:text-[#9EA8A2]">Today</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#141916] dark:text-[#EEF2EF]">
              {allCompletedCount}/{allScheduledCount}
            </p>
          </div>
          <svg width="60" height="60" viewBox="0 0 60 60" aria-hidden="true" className="shrink-0">
            <circle
              cx="30"
              cy="30"
              r={radius}
              fill="none"
              className="stroke-[#E4E7E4] dark:stroke-[#262D29]"
              strokeWidth="5"
            />
            <circle
              cx="30"
              cy="30"
              r={radius}
              fill="none"
              className="stroke-[#1F5E45] dark:stroke-[#3F9E78] transition-all duration-300"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 30 30)"
            />
            <text
              x="30"
              y="34"
              textAnchor="middle"
              className="fill-[#141916] dark:fill-[#EEF2EF] font-mono text-[11px] font-medium"
            >
              {completionPct}%
            </text>
          </svg>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] p-4">
          <p className="text-xs text-[#5A625D] dark:text-[#9EA8A2]">Current streak</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#141916] dark:text-[#EEF2EF]">
            {currentStreak}
            <span className="ml-1 text-sm font-sans font-normal text-[#5A625D] dark:text-[#9EA8A2]">
              days
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('rewards')}
          className="text-left rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] p-4 hover:border-[#1F5E45]/50 dark:hover:border-[#3F9E78]/50 transition-colors"
        >
          <p className="text-xs text-[#5A625D] dark:text-[#9EA8A2]">Reward points</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1F5E45] dark:text-[#63C09A]">
            {pointsBalance.toLocaleString()}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('workouts')}
          className="text-left rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] p-4 hover:border-[#1F5E45]/50 dark:hover:border-[#3F9E78]/50 transition-colors"
        >
          <p className="text-xs text-[#5A625D] dark:text-[#9EA8A2]">Workouts today</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#141916] dark:text-[#EEF2EF]">
            {todaysWorkouts.filter((w) => completedWorkoutIds.has(w.id)).length}/{todaysWorkouts.length}
          </p>
        </button>
      </div>

      {/* Date scroller */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E4E7E4] dark:border-[#262D29]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => subDays(d, 1))}
            aria-label="Previous day"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#E4E7E4] dark:border-[#262D29] text-[#5A625D] dark:text-[#9EA8A2] hover:bg-white dark:hover:bg-[#161B19] transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1 overflow-x-auto">
            {weekStrip.map((day) => {
              const active = isSameDay(day, selectedDate);
              const isToday = isSameDay(day, new Date());
              return (
                <button
                  key={dateKey(day)}
                  type="button"
                  onClick={() => setSelectedDate(day)}
                  className={`min-h-[44px] min-w-[46px] px-2 py-1.5 rounded-lg flex flex-col items-center justify-center transition-colors shrink-0 ${
                    active
                      ? 'bg-[#1F5E45] dark:bg-[#3F9E78] text-white dark:text-[#0B120F]'
                      : 'text-[#5A625D] dark:text-[#9EA8A2] hover:bg-[#ECEFEC] dark:hover:bg-[#1D2320]'
                  }`}
                >
                  <span className="text-[11px] font-medium leading-none">{DAY_SHORT[day.getDay()]}</span>
                  <span className="mt-1 font-mono text-sm font-semibold tabular-nums leading-none">
                    {format(day, 'd')}
                  </span>
                  {isToday && !active && (
                    <span className="mt-0.5 text-[9px] font-medium text-[#1F5E45] dark:text-[#63C09A] leading-none">
                      now
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDays(d, 1))}
            aria-label="Next day"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#E4E7E4] dark:border-[#262D29] text-[#5A625D] dark:text-[#9EA8A2] hover:bg-white dark:hover:bg-[#161B19] transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          {!isSameDay(selectedDate, new Date()) && (
            <button
              type="button"
              onClick={() => setSelectedDate(new Date())}
              className="min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#323C37] text-[#141916] dark:text-[#EEF2EF] hover:bg-white dark:hover:bg-[#161B19] whitespace-nowrap"
            >
              Jump to today
            </button>
          )}
          <button
            type="button"
            onClick={openNew}
            className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#3F9E78] text-white dark:text-[#0B120F] hover:opacity-90 transition-opacity inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            New habit
          </button>
        </div>
      </div>

      {/* Category filter + main two-column layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
        <div className="xl:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <h2 className="font-display text-lg font-semibold text-[#141916] dark:text-[#EEF2EF]">
              {format(selectedDate, 'EEEE, MMMM d')}
            </h2>
            {activeHabits.length > 0 && (
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#ECEFEC] dark:bg-[#1A201D] overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    categoryFilter === 'all'
                      ? 'bg-white dark:bg-[#262E2A] text-[#141916] dark:text-[#EEF2EF] shadow-xs'
                      : 'text-[#5A625D] dark:text-[#9EA8A2] hover:text-[#141916] dark:hover:text-[#EEF2EF]'
                  }`}
                >
                  All
                </button>
                {HABIT_CATEGORIES.map((cat) => (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setCategoryFilter(cat.value)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      categoryFilter === cat.value
                        ? 'bg-white dark:bg-[#262E2A] text-[#141916] dark:text-[#EEF2EF] shadow-xs'
                        : 'text-[#5A625D] dark:text-[#9EA8A2] hover:text-[#141916] dark:hover:text-[#EEF2EF]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeHabits.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] p-10 text-center">
              <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#EEF2EF]">
                Start tracking your daily habits
              </h3>
              <p className="mt-2 text-sm text-[#5A625D] dark:text-[#9EA8A2] max-w-md mx-auto">
                Add your first custom habit with a reminder time, schedule, and reward points, or
                load a simple starter set to customize.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={openNew}
                  className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#3F9E78] text-white dark:text-[#0B120F] hover:opacity-90 whitespace-nowrap"
                >
                  Create first habit
                </button>
                <button
                  type="button"
                  onClick={onAddStarterHabits}
                  className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#323C37] text-[#141916] dark:text-[#EEF2EF] hover:bg-[#F2F4F2] dark:hover:bg-[#232A27] whitespace-nowrap"
                >
                  Add starter habits
                </button>
              </div>
            </div>
          ) : scheduledToday.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] p-8 text-center">
              <p className="text-sm text-[#5A625D] dark:text-[#9EA8A2]">
                No habits scheduled for this filter on {DAY_LABELS[dayOfWeek]}.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] divide-y divide-[#ECEFEC] dark:divide-[#232A27]">
              {scheduledToday.map((habit) => {
                const done = completedSet.has(habit.id);
                const streak = streakByHabit.get(habit.id) || 0;
                const isBusy = busyHabitId === habit.id;
                const catLabel =
                  HABIT_CATEGORIES.find((c) => c.value === habit.category)?.label || habit.category;
                return (
                  <div
                    key={habit.id}
                    className="flex items-center gap-4 px-4 sm:px-5 py-4 hover:bg-[#FAFBF9] dark:hover:bg-[#1A201D] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggle(habit)}
                      disabled={isBusy}
                      aria-label={done ? `Mark ${habit.title} incomplete` : `Complete ${habit.title}`}
                      aria-pressed={done}
                      className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center shrink-0 border-2 transition-all duration-150 ${
                        done
                          ? 'bg-[#1F5E45] dark:bg-[#3F9E78] border-[#1F5E45] dark:border-[#3F9E78] text-white dark:text-[#0B120F]'
                          : 'border-[#C5CCC7] dark:border-[#3C4641] hover:border-[#1F5E45] dark:hover:border-[#3F9E78]'
                      }`}
                    >
                      {done && <Check className="w-5 h-5" strokeWidth={2.5} />}
                    </button>

                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-sm font-medium truncate ${
                          done
                            ? 'line-through text-[#7B847E] dark:text-[#6E7872]'
                            : 'text-[#141916] dark:text-[#EEF2EF]'
                        }`}
                      >
                        {habit.title}
                      </p>
                      <div className="mt-1 flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-[#5A625D] dark:text-[#9EA8A2]">
                        <span>{catLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {habit.reminderTime || 'Anytime'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{habit.durationMinutes} min</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">+{habit.pointsReward} pts</span>
                        {streak > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-[#1F5E45] dark:text-[#63C09A]">
                              {streak}d streak
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(habit)}
                        aria-label={`Edit ${habit.title}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA8A2] hover:bg-[#ECEFEC] dark:hover:bg-[#232A27] hover:text-[#141916] dark:hover:text-[#EEF2EF] transition-colors"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(habit)}
                        aria-label={`Delete ${habit.title}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA8A2] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1515] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Side agenda: Routines & Workouts */}
        <div className="xl:col-span-4 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#141916] dark:text-[#EEF2EF]">
                Routines today
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('routines')}
                className="text-xs font-medium text-[#1F5E45] dark:text-[#63C09A] hover:underline whitespace-nowrap"
              >
                Manage
              </button>
            </div>
            {todaysRoutines.length === 0 ? (
              <p className="text-sm text-[#5A625D] dark:text-[#9EA8A2] py-3 border-t border-[#E4E7E4] dark:border-[#262D29]">
                No daily routines scheduled for {DAY_LABELS[dayOfWeek]}.
              </p>
            ) : (
              <div className="border-t border-[#E4E7E4] dark:border-[#262D29] divide-y divide-[#ECEFEC] dark:divide-[#232A27]">
                {todaysRoutines.map((r) => {
                  const doneCount = r.habitIds.filter((id) => completedSet.has(id)).length;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onNavigateTab('routines')}
                      className="w-full text-left py-3.5 hover:opacity-80 transition-opacity"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[#141916] dark:text-[#EEF2EF] truncate">
                          {r.title}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA8A2] shrink-0">
                          {doneCount}/{r.habitIds.length}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#5A625D] dark:text-[#9EA8A2]">
                        <span className="capitalize">{r.timeOfDay}</span> ·{' '}
                        <span className="font-mono tabular-nums">{r.startTime}</span> · +
                        <span className="font-mono tabular-nums">{r.bonusPoints}</span> bonus pts
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#141916] dark:text-[#EEF2EF]">
                Workouts today
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('workouts')}
                className="text-xs font-medium text-[#1F5E45] dark:text-[#63C09A] hover:underline whitespace-nowrap"
              >
                Open studio
              </button>
            </div>
            {todaysWorkouts.length === 0 ? (
              <p className="text-sm text-[#5A625D] dark:text-[#9EA8A2] py-3 border-t border-[#E4E7E4] dark:border-[#262D29]">
                Rest day — no workouts scheduled for {DAY_LABELS[dayOfWeek]}.
              </p>
            ) : (
              <div className="border-t border-[#E4E7E4] dark:border-[#262D29] divide-y divide-[#ECEFEC] dark:divide-[#232A27]">
                {todaysWorkouts.map((w) => {
                  const done = completedWorkoutIds.has(w.id);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onNavigateTab('workouts')}
                      className="w-full text-left py-3.5 flex items-start gap-3 hover:opacity-80 transition-opacity"
                    >
                      <Dumbbell className="w-4 h-4 mt-0.5 text-[#5A625D] dark:text-[#9EA8A2] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-[#141916] dark:text-[#EEF2EF] truncate">
                            {w.title}
                          </span>
                          <span
                            className={`text-xs font-medium shrink-0 ${
                              done
                                ? 'text-[#1F5E45] dark:text-[#63C09A]'
                                : 'text-[#5A625D] dark:text-[#9EA8A2]'
                            }`}
                          >
                            {done ? 'Logged' : 'Start'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#5A625D] dark:text-[#9EA8A2]">
                          <span className="font-mono tabular-nums">{w.scheduledTime}</span> ·{' '}
                          <span className="font-mono tabular-nums">{w.durationMinutes} min</span> ·{' '}
                          <span className="font-mono tabular-nums">{w.exercises.length} exercises</span>
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#141916] dark:text-[#EEF2EF]">
                Meals today
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('meals')}
                className="text-xs font-medium text-[#1F5E45] dark:text-[#63C09A] hover:underline whitespace-nowrap"
              >
                Open planner
              </button>
            </div>
            {todaysMeals.length === 0 ? (
              <p className="text-sm text-[#5A625D] dark:text-[#9EA8A2] py-3 border-t border-[#E4E7E4] dark:border-[#262D29]">
                No meals planned for {DAY_LABELS[dayOfWeek]}.
              </p>
            ) : (
              <div className="border-t border-[#E4E7E4] dark:border-[#262D29] divide-y divide-[#ECEFEC] dark:divide-[#232A27]">
                {todaysMeals.map((m) => {
                  const slotName = MEAL_SLOTS.find((s) => s.value === m.slot)?.label || m.slot;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onNavigateTab('meals')}
                      className="w-full text-left py-3.5 flex items-start gap-3 hover:opacity-80 transition-opacity"
                    >
                      <UtensilsCrossed className="w-4 h-4 mt-0.5 text-[#5A625D] dark:text-[#9EA8A2] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-[#141916] dark:text-[#EEF2EF] truncate">
                            {m.title}
                          </span>
                          <span
                            className={`text-xs font-medium shrink-0 ${
                              m.prepped
                                ? 'text-[#1F5E45] dark:text-[#63C09A]'
                                : 'text-[#5A625D] dark:text-[#9EA8A2]'
                            }`}
                          >
                            {m.prepped ? 'Prepped' : 'Planned'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#5A625D] dark:text-[#9EA8A2]">
                          <span>{slotName}</span> ·{' '}
                          <span className="font-mono tabular-nums">{m.calories} kcal</span> ·{' '}
                          <span className="font-mono tabular-nums">{m.proteinGrams}g protein</span>
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Create / Edit Habit Modal */}
      {editingHabit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveForm}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] p-6 shadow-xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#EEF2EF]">
                {isNewHabit ? 'Create habit' : 'Edit habit'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingHabit(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-[#5A625D] dark:text-[#9EA8A2] hover:bg-[#ECEFEC] dark:hover:bg-[#232A27]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA8A2] mb-1.5">
                  Habit title
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.titleMax}
                  value={editingHabit.title}
                  onChange={(e) => setEditingHabit({ ...editingHabit, title: e.target.value })}
                  placeholder="Read 20 pages"
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#0E1110] border border-[#D7DDD8] dark:border-[#323C37] text-sm text-[#141916] dark:text-[#EEF2EF] focus:outline-none focus:ring-2 focus:ring-[#1F5E45] dark:focus:ring-[#3F9E78]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA8A2] mb-1.5">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.descMax}
                  value={editingHabit.description}
                  onChange={(e) =>
                    setEditingHabit({ ...editingHabit, description: e.target.value })
                  }
                  placeholder="Before checking email or phone"
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#0E1110] border border-[#D7DDD8] dark:border-[#323C37] text-sm text-[#141916] dark:text-[#EEF2EF] focus:outline-none focus:ring-2 focus:ring-[#1F5E45] dark:focus:ring-[#3F9E78]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA8A2] mb-1.5">
                    Category
                  </label>
                  <select
                    value={editingHabit.category}
                    onChange={(e) => {
                      const cat = e.target.value as HabitCategory;
                      const color =
                        HABIT_CATEGORIES.find((c) => c.value === cat)?.color || '#1F5E45';
                      setEditingHabit({ ...editingHabit, category: cat, color });
                    }}
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#0E1110] border border-[#D7DDD8] dark:border-[#323C37] text-sm text-[#141916] dark:text-[#EEF2EF]"
                  >
                    {HABIT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA8A2] mb-1.5">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> Reminder time
                    </span>
                  </label>
                  <input
                    type="time"
                    value={editingHabit.reminderTime}
                    onChange={(e) =>
                      setEditingHabit({ ...editingHabit, reminderTime: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#0E1110] border border-[#D7DDD8] dark:border-[#323C37] text-sm font-mono tabular-nums text-[#141916] dark:text-[#EEF2EF]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA8A2] mb-1.5">
                    Duration (minutes)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={480}
                    value={editingHabit.durationMinutes}
                    onChange={(e) =>
                      setEditingHabit({
                        ...editingHabit,
                        durationMinutes: Number(e.target.value) || 15,
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#0E1110] border border-[#D7DDD8] dark:border-[#323C37] text-sm font-mono tabular-nums text-[#141916] dark:text-[#EEF2EF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA8A2] mb-1.5">
                    Reward points
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={editingHabit.pointsReward}
                    onChange={(e) =>
                      setEditingHabit({
                        ...editingHabit,
                        pointsReward: Number(e.target.value) || 10,
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#0E1110] border border-[#D7DDD8] dark:border-[#323C37] text-sm font-mono tabular-nums text-[#141916] dark:text-[#EEF2EF]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA8A2] mb-2">
                  Schedule days
                </label>
                <div className="grid grid-cols-7 gap-1.5">
                  {DAY_LABELS.map((label, idx) => {
                    const selected = editingHabit.frequencyDays.includes(idx);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => toggleDayInForm(idx)}
                        className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors border ${
                          selected
                            ? 'bg-[#1F5E45] dark:bg-[#3F9E78] border-[#1F5E45] dark:border-[#3F9E78] text-white dark:text-[#0B120F]'
                            : 'border-[#D7DDD8] dark:border-[#323C37] text-[#5A625D] dark:text-[#9EA8A2] hover:bg-[#F2F4F2] dark:hover:bg-[#232A27]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-[#141916] dark:text-[#EEF2EF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingHabit.reminderEnabled}
                  onChange={(e) =>
                    setEditingHabit({ ...editingHabit, reminderEnabled: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#1F5E45]"
                />
                Enable daily reminder notification at scheduled time
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E4E7E4] dark:border-[#262D29]">
              <button
                type="button"
                onClick={() => setEditingHabit(null)}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#323C37] text-[#141916] dark:text-[#EEF2EF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#3F9E78] text-white dark:text-[#0B120F] hover:opacity-90 disabled:opacity-60"
              >
                {saving ? 'Saving...' : isNewHabit ? 'Create habit' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete habit?"
        description={
          confirmDelete
            ? `Remove "${confirmDelete.title}" from your habit tracker? Past completion history will remain recorded.`
            : ''
        }
        confirmLabel="Delete habit"
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          const id = confirmDelete.id;
          setConfirmDelete(null);
          await onDeleteHabit(id);
        }}
      />
    </div>
  );
};
