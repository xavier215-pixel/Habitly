import { format, subDays, getDay, parseISO } from 'date-fns';
import { Habit, HabitLog, WorkoutLog } from '../types';

export function todayKey(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function dateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function isHabitScheduledOnDate(habit: Habit, date: Date): boolean {
  if (habit.archived) return false;
  if (habit.frequencyDays.length === 0) return true;
  return habit.frequencyDays.includes(getDay(date));
}

export interface HabitStreakStats {
  habitId: string;
  currentStreak: number;
  longestStreak: number;
  completionRate30d: number;
  completedCount30d: number;
  scheduledCount30d: number;
}

export function computeHabitStreaks(
  habit: Habit,
  logs: HabitLog[],
  today: Date = new Date()
): HabitStreakStats {
  const completedDates = new Set(
    logs.filter((l) => l.habitId === habit.id && l.completed).map((l) => l.date)
  );

  // Current streak: walk backwards from today (if today isn't completed yet, allow starting from yesterday so streaks don't vanish mid-day).
  let currentStreak = 0;
  let cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const todayStr = dateKey(cursor);
  if (isHabitScheduledOnDate(habit, cursor) && !completedDates.has(todayStr)) {
    cursor = subDays(cursor, 1);
  }

  for (let i = 0; i < 365; i++) {
    const key = dateKey(cursor);
    if (isHabitScheduledOnDate(habit, cursor)) {
      if (completedDates.has(key)) {
        currentStreak++;
      } else {
        break;
      }
    }
    cursor = subDays(cursor, 1);
  }

  // Longest streak across all recorded completed dates respecting scheduled days
  const sortedDates = [...completedDates].sort();
  let longestStreak = currentStreak;
  if (sortedDates.length > 0) {
    let run = 0;
    const firstDate = parseISO(sortedDates[0]);
    const endDate = today;
    const totalDays = Math.min(
      365,
      Math.max(1, Math.round((endDate.getTime() - firstDate.getTime()) / 86_400_000) + 1)
    );
    const scanStart = subDays(endDate, totalDays - 1);
    for (let i = 0; i < totalDays; i++) {
      const d = new Date(scanStart.getFullYear(), scanStart.getMonth(), scanStart.getDate() + i);
      if (!isHabitScheduledOnDate(habit, d)) continue;
      if (completedDates.has(dateKey(d))) {
        run++;
        if (run > longestStreak) longestStreak = run;
      } else {
        run = 0;
      }
    }
  }

  // 30-day completion rate
  let scheduled30 = 0;
  let completed30 = 0;
  for (let i = 0; i < 30; i++) {
    const d = subDays(today, i);
    if (isHabitScheduledOnDate(habit, d)) {
      scheduled30++;
      if (completedDates.has(dateKey(d))) completed30++;
    }
  }

  return {
    habitId: habit.id,
    currentStreak,
    longestStreak,
    completionRate30d: scheduled30 > 0 ? Math.round((completed30 / scheduled30) * 100) : 0,
    completedCount30d: completed30,
    scheduledCount30d: scheduled30,
  };
}

export function computeOverallStreak(habits: Habit[], logs: HabitLog[], today: Date = new Date()): {
  currentPerfectStreak: number;
  bestStreak: number;
  rate7d: number;
  rate30d: number;
  totalCompletions: number;
} {
  const active = habits.filter((h) => !h.archived);
  const completedMap = new Set(logs.filter((l) => l.completed).map((l) => `${l.habitId}_${l.date}`));
  const totalCompletions = logs.filter((l) => l.completed).length;

  if (active.length === 0) {
    return { currentPerfectStreak: 0, bestStreak: 0, rate7d: 0, rate30d: 0, totalCompletions };
  }

  const perHabit = active.map((h) => computeHabitStreaks(h, logs, today));
  const bestStreak = Math.max(0, ...perHabit.map((s) => s.longestStreak));

  // Overall daily momentum streak: day counts if at least 1 scheduled habit was completed (>= 50% recommended)
  let currentPerfectStreak = 0;
  let startOffset = 0;
  const todayScheduled = active.filter((h) => isHabitScheduledOnDate(h, today));
  const todayDone = todayScheduled.filter((h) => completedMap.has(`${h.id}_${dateKey(today)}`)).length;
  if (todayScheduled.length > 0 && todayDone === 0) {
    startOffset = 1;
  }

  for (let i = startOffset; i < 365; i++) {
    const d = subDays(today, i);
    const sched = active.filter((h) => isHabitScheduledOnDate(h, d));
    if (sched.length === 0) continue;
    const done = sched.filter((h) => completedMap.has(`${h.id}_${dateKey(d)}`)).length;
    if (done > 0) {
      currentPerfectStreak++;
    } else {
      break;
    }
  }

  const calcRate = (days: number) => {
    let sched = 0;
    let done = 0;
    for (let i = 0; i < days; i++) {
      const d = subDays(today, i);
      const dk = dateKey(d);
      for (const h of active) {
        if (isHabitScheduledOnDate(h, d)) {
          sched++;
          if (completedMap.has(`${h.id}_${dk}`)) done++;
        }
      }
    }
    return sched > 0 ? Math.round((done / sched) * 100) : 0;
  };

  return {
    currentPerfectStreak,
    bestStreak,
    rate7d: calcRate(7),
    rate30d: calcRate(30),
    totalCompletions,
  };
}

export interface DailySeriesPoint {
  date: string;
  label: string;
  completed: number;
  scheduled: number;
  rate: number;
  workouts: number;
}

export function buildDailyTrendSeries(
  habits: Habit[],
  logs: HabitLog[],
  workoutLogs: WorkoutLog[],
  days = 14
): DailySeriesPoint[] {
  const active = habits.filter((h) => !h.archived);
  const completedMap = new Set(logs.filter((l) => l.completed).map((l) => `${l.habitId}_${l.date}`));
  const workoutCounts = new Map<string, number>();
  for (const wl of workoutLogs) {
    workoutCounts.set(wl.date, (workoutCounts.get(wl.date) || 0) + 1);
  }

  const today = new Date();
  const points: DailySeriesPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = subDays(today, i);
    const dk = dateKey(d);
    const sched = active.filter((h) => isHabitScheduledOnDate(h, d)).length;
    const done = active.filter(
      (h) => isHabitScheduledOnDate(h, d) && completedMap.has(`${h.id}_${dk}`)
    ).length;
    points.push({
      date: dk,
      label: format(d, 'MMM d'),
      completed: done,
      scheduled: sched,
      rate: sched > 0 ? Math.round((done / sched) * 100) : 0,
      workouts: workoutCounts.get(dk) || 0,
    });
  }
  return points;
}

export interface HeatmapCell {
  date: string;
  label: string;
  completed: number;
  scheduled: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export function buildHeatmapCells(habits: Habit[], logs: HabitLog[], weeks = 12): HeatmapCell[] {
  const active = habits.filter((h) => !h.archived);
  const completedMap = new Set(logs.filter((l) => l.completed).map((l) => `${l.habitId}_${l.date}`));
  const totalDays = weeks * 7;
  const today = new Date();
  const cells: HeatmapCell[] = [];

  for (let i = totalDays - 1; i >= 0; i--) {
    const d = subDays(today, i);
    const dk = dateKey(d);
    const sched = active.filter((h) => isHabitScheduledOnDate(h, d)).length;
    const done = active.filter(
      (h) => isHabitScheduledOnDate(h, d) && completedMap.has(`${h.id}_${dk}`)
    ).length;
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (done > 0) {
      const ratio = sched > 0 ? done / sched : 1;
      if (ratio >= 0.9) level = 4;
      else if (ratio >= 0.65) level = 3;
      else if (ratio >= 0.35) level = 2;
      else level = 1;
    }
    cells.push({
      date: dk,
      label: format(d, 'EEE, MMM d'),
      completed: done,
      scheduled: sched,
      level,
    });
  }
  return cells;
}

export function buildWeekdayBreakdown(habits: Habit[], logs: HabitLog[]) {
  const active = habits.filter((h) => !h.archived);
  const completedMap = new Set(logs.filter((l) => l.completed).map((l) => `${l.habitId}_${l.date}`));
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const stats = names.map((day) => ({ day, completed: 0, scheduled: 0, rate: 0 }));

  const today = new Date();
  for (let i = 0; i < 56; i++) {
    const d = subDays(today, i);
    const dow = getDay(d);
    const dk = dateKey(d);
    for (const h of active) {
      if (isHabitScheduledOnDate(h, d)) {
        stats[dow].scheduled++;
        if (completedMap.has(`${h.id}_${dk}`)) stats[dow].completed++;
      }
    }
  }

  return stats.map((s) => ({
    ...s,
    rate: s.scheduled > 0 ? Math.round((s.completed / s.scheduled) * 100) : 0,
  }));
}
