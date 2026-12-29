import React, { useMemo, useRef, useState } from 'react';
import { addDays, format, isSameDay, subDays } from 'date-fns';
import {
  Activity,
  Bell,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Droplets,
  Dumbbell,
  Edit3,
  HeartPulse,
  MoonStar,
  Plus,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  CalendarEventItem,
  DailyHealthLog,
  DAY_LABELS,
  DAY_SHORT,
  GradeGoal,
  HABIT_CATEGORIES,
  Habit,
  HabitCategory,
  HabitLog,
  LIMITS,
  MealPlanEntry,
  NavTab,
  ReadingGoal,
  ReminderRule,
  Routine,
  StudyBlock,
  StudySessionLog,
  WorkoutLog,
  WorkoutRoutine,
} from '../types';
import { computeHabitStreaks, dateKey, isHabitScheduledOnDate } from '../lib/streaks';
import { ConfirmDialog } from './ConfirmDialog';
import { createDefaultHealthLog, makeId } from '../lib/dataService';

interface TodayViewProps {
  userId: string;
  displayName: string;
  profileAvatarDataUrl?: string;
  habits: Habit[];
  habitLogs: HabitLog[];
  routines: Routine[];
  workouts: WorkoutRoutine[];
  workoutLogs: WorkoutLog[];
  mealPlans?: MealPlanEntry[];
  calendarEvents?: CalendarEventItem[];
  healthLogs?: DailyHealthLog[];
  reminders?: ReminderRule[];
  studyBlocks?: StudyBlock[];
  studySessions?: StudySessionLog[];
  readingGoals?: ReadingGoal[];
  gradeGoals?: GradeGoal[];
  pointsBalance: number;
  currentStreak: number;
  onToggleHabit: (habit: Habit, dateStr: string, completed: boolean) => Promise<void>;
  onSaveHabit: (habit: Habit) => Promise<void>;
  onDeleteHabit: (habitId: string) => Promise<void>;
  onAddStarterHabits: () => Promise<void>;
  onQuickAddWater: (dateStr: string, amountMl: number) => Promise<void>;
  onUpdateProfile: (patch: { displayName?: string; profileAvatarDataUrl?: string }) => Promise<void>;
  onNavigateTab: (tab: NavTab) => void;
}

const DEFAULT_AVATAR = '/src/assets/images/default_profile_avatar_1798529143375.jpg';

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

function greetingForHour(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

interface ProgressRingProps {
  label: string;
  valueLabel: string;
  subLabel: string;
  pct: number;
  color: string;
  onClick: () => void;
}

const ProgressRingCard: React.FC<ProgressRingProps> = ({
  label,
  valueLabel,
  subLabel,
  pct,
  color,
  onClick,
}) => {
  const safePct = Math.max(0, Math.min(100, pct));
  const r = 30;
  const c = 2 * Math.PI * r;
  const offset = c - (safePct / 100) * c;
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-2xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4 flex flex-col items-center text-center gap-2.5 hover:border-[#1F5E45]/50 dark:hover:border-[#9B6CFF]/50 transition-colors"
    >
      <div className="relative w-[76px] h-[76px] flex items-center justify-center">
        <svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true">
          <circle
            cx="38"
            cy="38"
            r={r}
            fill="none"
            className="stroke-[#ECEFEC] dark:stroke-[#1B2236]"
            strokeWidth="6.5"
          />
          <circle
            cx="38"
            cy="38"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            transform="rotate(-90 38 38)"
            className="transition-all duration-300"
          />
        </svg>
        <span className="absolute font-mono text-sm font-bold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
          {safePct}%
        </span>
      </div>
      <div>
        <p className="text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">{label}</p>
        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
          {valueLabel} · {subLabel}
        </p>
      </div>
    </button>
  );
};

export const TodayView: React.FC<TodayViewProps> = ({
  userId,
  displayName,
  profileAvatarDataUrl,
  habits,
  habitLogs,
  routines,
  workouts,
  workoutLogs,
  mealPlans = [],
  calendarEvents = [],
  healthLogs = [],
  reminders = [],
  studyBlocks = [],
  studySessions = [],
  readingGoals = [],
  gradeGoals = [],
  pointsBalance,
  currentStreak,
  onToggleHabit,
  onSaveHabit,
  onDeleteHabit,
  onAddStarterHabits,
  onQuickAddWater,
  onUpdateProfile,
  onNavigateTab,
}) => {
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [categoryFilter, setCategoryFilter] = useState<HabitCategory | 'all'>('all');
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [isNewHabit, setIsNewHabit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyHabitId, setBusyHabitId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Habit | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const selectedKey = dateKey(selectedDate);
  const dayOfWeek = selectedDate.getDay();
  const displayGreetingName =
    displayName && displayName !== 'Local Workspace' ? displayName : 'there';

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
  const habitPct =
    allScheduledCount > 0 ? Math.round((allCompletedCount / allScheduledCount) * 100) : 0;

  const todaysWorkouts = useMemo(
    () => workouts.filter((w) => w.scheduledDays.length === 0 || w.scheduledDays.includes(dayOfWeek)),
    [workouts, dayOfWeek]
  );
  const completedWorkoutIds = useMemo(
    () => new Set(workoutLogs.filter((wl) => wl.date === selectedKey).map((wl) => wl.workoutId)),
    [workoutLogs, selectedKey]
  );
  const workoutMinsToday = workoutLogs
    .filter((w) => w.date === selectedKey)
    .reduce((sum, w) => sum + w.durationMinutes, 0);

  const todaysRoutines = useMemo(
    () => routines.filter((r) => r.daysOfWeek.length === 0 || r.daysOfWeek.includes(dayOfWeek)),
    [routines, dayOfWeek]
  );

  const todaysMeals = useMemo(
    () => mealPlans.filter((m) => m.date === selectedKey),
    [mealPlans, selectedKey]
  );
  const preppedMealsCount = todaysMeals.filter((m) => m.prepped).length;
  const mealPct =
    todaysMeals.length > 0 ? Math.round((preppedMealsCount / todaysMeals.length) * 100) : 0;

  const selectedHealth = useMemo(
    () => healthLogs.find((h) => h.date === selectedKey) ?? createDefaultHealthLog(selectedKey),
    [healthLogs, selectedKey]
  );
  const effectiveActiveMins = Math.max(selectedHealth.activeMinutes, workoutMinsToday);
  const healthPct = useMemo(() => {
    const s = Math.min(1, selectedHealth.sleepHours / 8);
    const w = Math.min(1, selectedHealth.waterMl / Math.max(500, selectedHealth.waterGoalMl));
    const a = Math.min(
      1,
      Math.max(
        selectedHealth.steps / Math.max(1000, selectedHealth.stepsGoal),
        effectiveActiveMins / Math.max(10, selectedHealth.activeMinutesGoal)
      )
    );
    const c = selectedHealth.checkInDone ? 1 : 0;
    return Math.round((s * 0.25 + w * 0.25 + a * 0.25 + c * 0.25) * 100);
  }, [selectedHealth, effectiveActiveMins]);

  const todaysStudyBlocks = useMemo(
    () =>
      studyBlocks.filter((b) => b.daysOfWeek.length === 0 || b.daysOfWeek.includes(dayOfWeek)),
    [studyBlocks, dayOfWeek]
  );
  const studyBlocksDone = todaysStudyBlocks.filter((b) =>
    b.completedDates.includes(selectedKey)
  ).length;
  const studyMinsToday = studySessions
    .filter((s) => s.date === selectedKey)
    .reduce((sum, s) => sum + s.durationMinutes, 0);
  const studyPct =
    todaysStudyBlocks.length > 0
      ? Math.round((studyBlocksDone / todaysStudyBlocks.length) * 100)
      : Math.min(100, Math.round((studyMinsToday / 60) * 100));

  const activeRemindersToday = useMemo(
    () =>
      reminders.filter(
        (r) => r.enabled && (r.daysOfWeek.length === 0 || r.daysOfWeek.includes(dayOfWeek))
      ),
    [reminders, dayOfWeek]
  );

  // Upcoming vertical timeline: combines future school/home events, today's reminders, and workouts
  const timelineItems = useMemo(() => {
    type TimelineItem = {
      id: string;
      time: string;
      dateLabel: string;
      title: string;
      subtitle: string;
      dotColor: string;
      labelColor: string;
      tag: string;
      tab: NavTab;
      sortKey: string;
    };
    const items: TimelineItem[] = [];

    for (const r of activeRemindersToday) {
      items.push({
        id: `rem_${r.id}`,
        time: r.time || 'Anytime',
        dateLabel: 'Today',
        title: r.title,
        subtitle: r.message || 'Scheduled reminder',
        dotColor: 'bg-[#FFBD69] dark:bg-[#FFBD69]',
        labelColor: 'text-[#B45309] dark:text-[#FFBD69]',
        tag: 'Reminder',
        tab: 'reminders',
        sortKey: `${selectedKey}_${r.time || '99:99'}`,
      });
    }

    for (const w of todaysWorkouts) {
      if (completedWorkoutIds.has(w.id)) continue;
      items.push({
        id: `wk_${w.id}`,
        time: w.scheduledTime,
        dateLabel: 'Today',
        title: `Workout: ${w.title}`,
        subtitle: `${w.durationMinutes} min session`,
        dotColor: 'bg-[#9B6CFF] dark:bg-[#9B6CFF]',
        labelColor: 'text-[#059669] dark:text-[#9B6CFF]',
        tag: 'Workout',
        tab: 'workouts',
        sortKey: `${selectedKey}_${w.scheduledTime}`,
      });
    }

    for (const b of todaysStudyBlocks) {
      if (b.completedDates.includes(selectedKey)) continue;
      items.push({
        id: `st_${b.id}`,
        time: b.startTime,
        dateLabel: 'Today',
        title: b.title,
        subtitle: `${b.subject} · ${b.durationMinutes} min`,
        dotColor: 'bg-[#9B6CFF] dark:bg-[#9B6CFF]',
        labelColor: 'text-[#4F46E5] dark:text-[#9B6CFF]',
        tag: 'Study',
        tab: 'study',
        sortKey: `${selectedKey}_${b.startTime}`,
      });
    }

    const upcomingEvs = calendarEvents
      .filter((ev) => ev.date >= selectedKey)
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          (a.allDay ? '00:00' : a.time).localeCompare(b.allDay ? '00:00' : b.time)
      )
      .slice(0, 5);

    for (const ev of upcomingEvs) {
      const isSchool = ev.category === 'school';
      const [y, m, d] = ev.date.split('-').map(Number);
      const dateLabel =
        ev.date === selectedKey
          ? 'Today'
          : y && m && d
            ? format(new Date(y, m - 1, d), 'EEE, MMM d')
            : ev.date;
      items.push({
        id: `ev_${ev.id}`,
        time: ev.allDay ? 'All day' : ev.time,
        dateLabel,
        title: ev.title,
        subtitle: ev.notes || (isSchool ? 'School event' : 'Home event'),
        dotColor: isSchool
          ? 'bg-[#DC2626] dark:bg-[#F87171]'
          : 'bg-[#2563EB] dark:bg-[#60A5FA]',
        labelColor: isSchool
          ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
          : 'text-[#1D4ED8] dark:text-[#93C5FD]',
        tag: isSchool ? 'School' : 'Home',
        tab: 'calendar',
        sortKey: `${ev.date}_${ev.allDay ? '00:00' : ev.time}`,
      });
    }

    return items.sort((a, b) => a.sortKey.localeCompare(b.sortKey)).slice(0, 6);
  }, [
    activeRemindersToday,
    todaysWorkouts,
    completedWorkoutIds,
    todaysStudyBlocks,
    calendarEvents,
    selectedKey,
  ]);

  // Smart Daily Briefing facts
  const habitsLeft = Math.max(0, allScheduledCount - allCompletedCount);
  const studyLeft = Math.max(0, todaysStudyBlocks.length - studyBlocksDone);
  const nextAppointment = calendarEvents
    .filter((ev) => ev.date >= selectedKey)
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))[0];

  const streakByHabit = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of activeHabits) {
      map.set(h.id, computeHabitStreaks(h, habitLogs).currentStreak);
    }
    return map;
  }, [activeHabits, habitLogs]);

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

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarFailed(false);
        void onUpdateProfile({ profileAvatarDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const openNewHabit = () => {
    setIsNewHabit(true);
    setEditingHabit(emptyHabitForm(userId));
  };

  const avatarSrc = !avatarFailed && profileAvatarDataUrl ? profileAvatarDataUrl : DEFAULT_AVATAR;

  const overallOverviewPct = Math.round(
    (habitPct + healthPct + studyPct + (todaysMeals.length > 0 ? mealPct : 0)) /
      (todaysMeals.length > 0 ? 4 : 3)
  );
  const ovR = 38;
  const ovC = 2 * Math.PI * ovR;
  const ovOffset = ovC - (overallOverviewPct / 100) * ovC;

  return (
    <div className="space-y-8">
      {/* 1. TOP HEADER: Greeting, profile picture, notification icon */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              setNameDraft(displayName === 'Local Workspace' ? '' : displayName);
              setEditingProfile(true);
            }}
            aria-label="Edit profile and photo"
            className="relative w-12 h-12 rounded-full overflow-hidden border-2 border-[#1F5E45]/30 dark:border-[#9B6CFF]/60 shrink-0 bg-[#121727] hover:scale-105 transition-transform"
          >
            <img
              src={avatarSrc}
              alt="Profile picture"
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-full h-full object-cover"
            />
          </button>
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7]">
              {format(selectedDate, 'EEEE, MMMM d')}
            </p>
            <button
              type="button"
              onClick={() => {
                setNameDraft(displayName === 'Local Workspace' ? '' : displayName);
                setEditingProfile(true);
              }}
              className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#141916] dark:text-[#F4F5FF] truncate block text-left hover:opacity-85"
            >
              {greetingForHour(new Date().getHours())}, {displayGreetingName}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('reminders')}
          aria-label="Open notifications and reminders"
          className="relative min-h-[44px] min-w-[44px] rounded-full bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] flex items-center justify-center text-[#141916] dark:text-[#F4F5FF] hover:border-[#9B6CFF]/60 transition-colors shrink-0"
        >
          <Bell className="w-5 h-5" />
          {activeRemindersToday.length > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[#9B6CFF] text-[#090B14] font-mono text-[10px] font-bold flex items-center justify-center">
              {activeRemindersToday.length}
            </span>
          )}
        </button>
      </div>

      {/* 2. MAIN FEATURE: Large Daily Overview Card (Smart Daily Briefing) */}
      <section className="rounded-3xl bg-gradient-to-br from-[#231946]/85 via-[#121727]/78 to-[#0E2438]/82 backdrop-blur-2xl border border-white/[0.14] shadow-[0_24px_60px_-16px_rgba(3,5,14,0.75),inset_0_1px_0_rgba(255,255,255,0.16)] p-6 sm:p-7 text-[#F4F5FF]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-4 flex-1 min-w-0">
            <div>
              <p className="text-xs font-medium uppercase tracking-widest text-[#9B6CFF]">
                Smart daily briefing
              </p>
              <h2 className="mt-1.5 font-display text-xl sm:text-2xl font-bold leading-snug text-[#F4F5FF]">
                {habitsLeft === 0 && allScheduledCount > 0
                  ? 'Every scheduled habit is complete today.'
                  : habitsLeft > 0
                    ? `${habitsLeft} habit${habitsLeft === 1 ? '' : 's'} left to keep your ${currentStreak}-day streak moving.`
                    : 'Your daily command center is ready — add habits or goals to get started.'}
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigateTab('routines')}
                className="text-left rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 p-3 transition-colors"
              >
                <p className="text-[11px] text-white/65">Tasks</p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#46D6A0]">
                  {allCompletedCount}/{allScheduledCount} habits
                </p>
                <p className="text-[11px] text-white/60 truncate">
                  {todaysRoutines.length} routine{todaysRoutines.length === 1 ? '' : 's'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('study')}
                className="text-left rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 p-3 transition-colors"
              >
                <p className="text-[11px] text-white/65">Goals</p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#9B6CFF]">
                  {studyLeft > 0 ? `${studyLeft} study left` : `${studyMinsToday}m focus`}
                </p>
                <p className="text-[11px] text-white/60 truncate">
                  {readingGoals.length} read · {gradeGoals.length} grades
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('reminders')}
                className="text-left rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 p-3 transition-colors"
              >
                <p className="text-[11px] text-white/65">Reminders</p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#FFBD69]">
                  {activeRemindersToday.length} active
                </p>
                <p className="text-[11px] text-white/60 truncate">
                  {todaysMeals.length} meal{todaysMeals.length === 1 ? '' : 's'} today
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('calendar')}
                className="text-left rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 p-3 transition-colors"
              >
                <p className="text-[11px] text-white/65">Next event</p>
                <p
                  className={`mt-0.5 text-sm font-semibold truncate ${
                    nextAppointment
                      ? nextAppointment.category === 'school'
                        ? 'text-[#FCA5A5]'
                        : 'text-[#93C5FD]'
                      : 'text-white/80'
                  }`}
                >
                  {nextAppointment ? nextAppointment.title : 'Clear schedule'}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-white/60 truncate">
                  {nextAppointment
                    ? `${nextAppointment.category === 'school' ? 'School' : 'Home'} · ${nextAppointment.date === selectedKey ? 'Today' : nextAppointment.date.slice(5)}`
                    : 'No appointments'}
                </p>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-5 shrink-0 lg:flex-col lg:items-center lg:gap-2">
            <div className="relative w-24 h-24 flex items-center justify-center">
              <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
                <circle
                  cx="48"
                  cy="48"
                  r={ovR}
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="7"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={ovR}
                  fill="none"
                  stroke="#46D6A0"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ovC}
                  strokeDashoffset={ovOffset}
                  transform="rotate(-90 48 48)"
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-xl font-bold tabular-nums text-[#F4F5FF]">
                  {overallOverviewPct}%
                </span>
                <span className="text-[10px] text-white/65">Today</span>
              </div>
            </div>
            <div className="text-left lg:text-center">
              <p className="font-mono text-sm font-semibold tabular-nums text-[#46D6A0]">
                {pointsBalance.toLocaleString()} pts
              </p>
              <p className="text-xs text-white/65">
                {currentStreak} day streak
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. PROGRESS SECTION: Beautiful circular progress indicators */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
          Daily progress
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <ProgressRingCard
            label="Habits"
            valueLabel={`${allCompletedCount}/${allScheduledCount}`}
            subLabel="done"
            pct={habitPct}
            color="#46D6A0"
            onClick={() => onNavigateTab('analytics')}
          />
          <ProgressRingCard
            label="Health"
            valueLabel={`${(selectedHealth.waterMl / 1000).toFixed(1)}L`}
            subLabel={`${selectedHealth.sleepHours}h`}
            pct={healthPct}
            color="#42D9FF"
            onClick={() => onNavigateTab('health')}
          />
          <ProgressRingCard
            label="Study"
            valueLabel={`${studyMinsToday}m`}
            subLabel={`${studyBlocksDone}/${todaysStudyBlocks.length}`}
            pct={studyPct}
            color="#9B6CFF"
            onClick={() => onNavigateTab('study')}
          />
          <ProgressRingCard
            label="Meals"
            valueLabel={`${preppedMealsCount}/${todaysMeals.length}`}
            subLabel="prepped"
            pct={mealPct}
            color="#FFBD69"
            onClick={() => onNavigateTab('meals')}
          />
        </div>
      </section>

      {/* 4. HEALTH SECTION: Individual information cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
            Health snapshot
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('health')}
            className="text-xs font-medium text-[#1F5E45] dark:text-[#9B6CFF] hover:underline whitespace-nowrap"
          >
            Open dashboard
          </button>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onNavigateTab('health')}
            className="text-left rounded-2xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4 space-y-2 hover:border-[#9B6CFF]/60 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7]">Sleep</span>
              <MoonStar className="w-4 h-4 text-[#4F46E5] dark:text-[#9B6CFF]" />
            </div>
            <p className="font-mono text-2xl font-bold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
              {selectedHealth.sleepHours > 0 ? `${selectedHealth.sleepHours.toFixed(1)}h` : '—'}
            </p>
            <p className="text-[11px] text-[#4F46E5] dark:text-[#9B6CFF]">
              Quality {selectedHealth.sleepQuality}/5
            </p>
          </button>

          <div className="rounded-2xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7]">Water</span>
              <Droplets className="w-4 h-4 text-[#0891B2] dark:text-[#42D9FF]" />
            </div>
            <p className="font-mono text-2xl font-bold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
              {(selectedHealth.waterMl / 1000).toFixed(2)}L
            </p>
            <button
              type="button"
              onClick={() => onQuickAddWater(selectedKey, 250)}
              className="min-h-[30px] px-2.5 rounded-lg bg-[#ECFEFF] dark:bg-[#0E2436] text-[11px] font-mono font-semibold text-[#0E7490] dark:text-[#8CE7FF] hover:opacity-90"
            >
              +250 ml
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('health')}
            className="text-left rounded-2xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4 space-y-2 hover:border-[#46D6A0]/60 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7]">Activity</span>
              <Activity className="w-4 h-4 text-[#059669] dark:text-[#46D6A0]" />
            </div>
            <p className="font-mono text-2xl font-bold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
              {selectedHealth.steps.toLocaleString()}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-[#059669] dark:text-[#46D6A0]">
              {effectiveActiveMins} active min
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('health')}
            className="text-left rounded-2xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4 space-y-2 hover:border-[#FFBD69]/60 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7]">Check-in</span>
              <HeartPulse className="w-4 h-4 text-[#D97706] dark:text-[#FFBD69]" />
            </div>
            <p className="font-display text-2xl font-bold text-[#141916] dark:text-[#F4F5FF]">
              {selectedHealth.checkInDone ? `${selectedHealth.mood}/5` : 'Log'}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-[#D97706] dark:text-[#FFBD69]">
              Energy {selectedHealth.energy}/5
            </p>
          </button>
        </div>
      </section>

      {/* 6. QUICK ACTIONS: Beautiful illustrated shortcuts */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
          Quick actions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => onNavigateTab('study')}
            className="text-left rounded-2xl bg-gradient-to-br from-[#EEF2FF]/80 to-[#E0E7FF]/70 dark:from-[#9B6CFF]/22 dark:to-[#121727]/65 backdrop-blur-xl border border-white/70 dark:border-[#9B6CFF]/35 shadow-[0_12px_30px_-12px_rgba(155,108,255,0.28),inset_0_1px_0_rgba(255,255,255,0.12)] p-4 space-y-2.5 hover:-translate-y-0.5 transition-all"
          >
            <span className="w-9 h-9 rounded-xl bg-[#4F46E5] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] flex items-center justify-center shadow-[0_6px_16px_rgba(155,108,255,0.4)]">
              <BookOpen className="w-4 h-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">Study timer</p>
              <p className="text-[11px] text-[#4338CA] dark:text-[#C4A7FF]">Focus &amp; grades</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('health')}
            className="text-left rounded-2xl bg-gradient-to-br from-[#ECFEFF]/80 to-[#CFFAFE]/70 dark:from-[#42D9FF]/20 dark:to-[#121727]/65 backdrop-blur-xl border border-white/70 dark:border-[#42D9FF]/35 shadow-[0_12px_30px_-12px_rgba(66,217,255,0.25),inset_0_1px_0_rgba(255,255,255,0.12)] p-4 space-y-2.5 hover:-translate-y-0.5 transition-all"
          >
            <span className="w-9 h-9 rounded-xl bg-[#0891B2] dark:bg-[#42D9FF] text-white dark:text-[#090B14] flex items-center justify-center shadow-[0_6px_16px_rgba(66,217,255,0.35)]">
              <Droplets className="w-4 h-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">Log health</p>
              <p className="text-[11px] text-[#0E7490] dark:text-[#8CE7FF]">Sleep &amp; water</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('meals')}
            className="text-left rounded-2xl bg-gradient-to-br from-[#FFFBEB]/85 to-[#FEF3C7]/70 dark:from-[#FFBD69]/18 dark:to-[#121727]/65 backdrop-blur-xl border border-white/70 dark:border-[#FFBD69]/35 shadow-[0_12px_30px_-12px_rgba(255,189,105,0.22),inset_0_1px_0_rgba(255,255,255,0.12)] p-4 space-y-2.5 hover:-translate-y-0.5 transition-all"
          >
            <span className="w-9 h-9 rounded-xl bg-[#D97706] dark:bg-[#FFBD69] text-white dark:text-[#090B14] flex items-center justify-center shadow-[0_6px_16px_rgba(255,189,105,0.35)]">
              <UtensilsCrossed className="w-4 h-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">Plan meals</p>
              <p className="text-[11px] text-[#B45309] dark:text-[#FFD599]">Prep &amp; groceries</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('calendar')}
            className="text-left rounded-2xl bg-gradient-to-br from-[#FEF2F2]/80 to-[#EFF6FF]/75 dark:from-[#DC2626]/20 dark:to-[#2563EB]/20 backdrop-blur-xl border border-white/70 dark:border-white/[0.14] shadow-[0_12px_30px_-12px_rgba(37,99,235,0.25),inset_0_1px_0_rgba(255,255,255,0.12)] p-4 space-y-2.5 hover:-translate-y-0.5 transition-all"
          >
            <span className="w-9 h-9 rounded-xl bg-[#DC2626] dark:bg-[#EF4444] text-white flex items-center justify-center shadow-[0_6px_16px_rgba(239,68,68,0.35)]">
              <Calendar className="w-4 h-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">Add event</p>
              <p className="text-[11px] text-[#5A625D] dark:text-[#93C5FD]">School &amp; home</p>
            </div>
          </button>

          <button
            type="button"
            onClick={openNewHabit}
            className="text-left rounded-2xl bg-gradient-to-br from-[#ECFDF5]/85 to-[#D1FAE5]/70 dark:from-[#46D6A0]/20 dark:to-[#121727]/65 backdrop-blur-xl border border-white/70 dark:border-[#46D6A0]/35 shadow-[0_12px_30px_-12px_rgba(70,214,160,0.25),inset_0_1px_0_rgba(255,255,255,0.12)] p-4 space-y-2.5 hover:-translate-y-0.5 transition-all"
          >
            <span className="w-9 h-9 rounded-xl bg-[#1F5E45] dark:bg-[#46D6A0] text-white dark:text-[#090B14] flex items-center justify-center shadow-[0_6px_16px_rgba(70,214,160,0.35)]">
              <Plus className="w-4 h-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">New habit</p>
              <p className="text-[11px] text-[#047857] dark:text-[#84E8C1]">Track daily</p>
            </div>
          </button>
        </div>
      </section>

      {/* Main Split: Today's Habits + 5. Upcoming Vertical Timeline */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
        <div className="xl:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
              Habits for {format(selectedDate, 'EEE, MMM d')}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedDate((d) => subDays(d, 1))}
                aria-label="Previous day"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#E4E7E4] dark:border-[#242D47] text-[#5A625D] dark:text-[#9EA7C7]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="hidden sm:flex items-center gap-1">
                {weekStrip.slice(2, 5).map((day) => {
                  const active = isSameDay(day, selectedDate);
                  return (
                    <button
                      key={dateKey(day)}
                      type="button"
                      onClick={() => setSelectedDate(day)}
                      className={`min-h-[36px] px-2.5 rounded-lg text-xs font-mono tabular-nums ${
                        active
                          ? 'bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] font-semibold'
                          : 'text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]'
                      }`}
                    >
                      {DAY_SHORT[day.getDay()]} {format(day, 'd')}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setSelectedDate((d) => addDays(d, 1))}
                aria-label="Next day"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#E4E7E4] dark:border-[#242D47] text-[#5A625D] dark:text-[#9EA7C7]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {activeHabits.length > 0 && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-black/[0.05] dark:bg-[#1B2236]/75 backdrop-blur-md overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  categoryFilter === 'all'
                    ? 'bg-white dark:bg-[#252E47] text-[#141916] dark:text-[#F4F5FF]'
                    : 'text-[#5A625D] dark:text-[#9EA7C7]'
                }`}
              >
                All
              </button>
              {HABIT_CATEGORIES.map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setCategoryFilter(cat.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    categoryFilter === cat.value
                      ? 'bg-white dark:bg-[#252E47] text-[#141916] dark:text-[#F4F5FF]'
                      : 'text-[#5A625D] dark:text-[#9EA7C7]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          )}

          {activeHabits.length === 0 ? (
            <div className="rounded-2xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-8 text-center">
              <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                Start tracking your daily habits
              </h3>
              <p className="mt-2 text-sm text-[#5A625D] dark:text-[#9EA7C7] max-w-md mx-auto">
                Add your first habit or load a simple starter set to customize.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={openNewHabit}
                  className="min-h-[42px] px-4 rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] text-sm font-medium"
                >
                  Create first habit
                </button>
                <button
                  type="button"
                  onClick={onAddStarterHabits}
                  className="min-h-[42px] px-4 rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-medium text-[#141916] dark:text-[#F4F5FF]"
                >
                  Add starter habits
                </button>
              </div>
            </div>
          ) : scheduledToday.length === 0 ? (
            <div className="rounded-2xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-8 text-center text-sm text-[#5A625D] dark:text-[#9EA7C7]">
              No habits scheduled for this filter on {DAY_LABELS[dayOfWeek]}.
            </div>
          ) : (
            <div className="rounded-2xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              {scheduledToday.map((habit) => {
                const done = completedSet.has(habit.id);
                const streak = streakByHabit.get(habit.id) || 0;
                const isBusy = busyHabitId === habit.id;
                return (
                  <div
                    key={habit.id}
                    className="flex items-center gap-3.5 px-4 sm:px-5 py-3.5 hover:bg-[#FAFBF9] dark:hover:bg-[#1B2236] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggle(habit)}
                      disabled={isBusy}
                      aria-label={done ? `Mark ${habit.title} incomplete` : `Complete ${habit.title}`}
                      className={`min-h-[42px] min-w-[42px] rounded-full flex items-center justify-center shrink-0 border-2 transition-colors ${
                        done
                          ? 'bg-[#1F5E45] dark:bg-[#9B6CFF] border-[#1F5E45] dark:border-[#9B6CFF] text-white dark:text-[#090B14]'
                          : 'border-[#C5CCC7] dark:border-[#3B4970] hover:border-[#9B6CFF]'
                      }`}
                    >
                      {done && <Check className="w-5 h-5" strokeWidth={2.5} />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-sm font-medium truncate ${
                          done
                            ? 'line-through text-[#7B847E] dark:text-[#6D7799]'
                            : 'text-[#141916] dark:text-[#F4F5FF]'
                        }`}
                      >
                        {habit.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                        <span className="font-mono tabular-nums">{habit.reminderTime || 'Anytime'}</span>{' '}
                        · <span className="font-mono tabular-nums">+{habit.pointsReward} pts</span>
                        {streak > 0 && (
                          <span className="text-[#1F5E45] dark:text-[#9B6CFF]">
                            {' '}· {streak}d streak
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewHabit(false);
                          setEditingHabit({ ...habit, frequencyDays: [...habit.frequencyDays] });
                        }}
                        aria-label={`Edit ${habit.title}`}
                        className="p-2 rounded-lg text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(habit)}
                        aria-label={`Delete ${habit.title}`}
                        className="p-2 rounded-lg text-[#5A625D] dark:text-[#9EA7C7] hover:text-[#DC2626] dark:hover:text-[#F87171]"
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

        {/* 5. UPCOMING SECTION: Vertical timeline of upcoming reminders & appointments */}
        <div className="xl:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
              Upcoming timeline
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('calendar')}
              className="text-xs font-medium text-[#1F5E45] dark:text-[#9B6CFF] hover:underline whitespace-nowrap"
            >
              View calendar
            </button>
          </div>

          <div className="rounded-2xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5">
            {timelineItems.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <Dumbbell className="w-5 h-5 mx-auto text-[#5A625D] dark:text-[#6D7799]" />
                <p className="text-sm text-[#5A625D] dark:text-[#9EA7C7]">
                  Your upcoming timeline is clear.
                </p>
                <p className="text-xs text-[#6B746E] dark:text-[#6D7799]">
                  Add a reminder, study block, workout, or School/Home event to see it here.
                </p>
              </div>
            ) : (
              <div className="relative space-y-0">
                {timelineItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigateTab(item.tab)}
                    className="w-full text-left flex gap-4 group relative pb-5 last:pb-0"
                  >
                    <div className="w-16 shrink-0 text-right pt-0.5">
                      <p className="font-mono text-xs font-semibold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
                        {item.time}
                      </p>
                      <p className="text-[10px] text-[#5A625D] dark:text-[#9EA7C7]">
                        {item.dateLabel}
                      </p>
                    </div>
                    <div className="relative flex flex-col items-center shrink-0">
                      <span className={`w-3 h-3 rounded-full mt-1.5 z-10 ${item.dotColor}`} />
                      {idx < timelineItems.length - 1 && (
                        <span className="w-px flex-1 bg-[#E4E7E4] dark:bg-[#242D47] mt-1" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 pt-0.5 group-hover:opacity-85 transition-opacity">
                      <p className="text-sm font-medium text-[#141916] dark:text-[#F4F5FF] truncate">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[#5A625D] dark:text-[#9EA7C7] truncate">
                        <span className={`font-medium ${item.labelColor}`}>{item.tag}</span> ·{' '}
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Profile & Avatar Modal */}
      {editingProfile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onUpdateProfile({ displayName: nameDraft.trim() || 'Local Workspace' });
              setEditingProfile(false);
            }}
            className="w-full max-w-sm rounded-2xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 shadow-xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                Your profile
              </h3>
              <button type="button" onClick={() => setEditingProfile(false)} aria-label="Close" className="p-1.5 text-[#5A625D] dark:text-[#9EA7C7]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-4">
              <img
                src={avatarSrc}
                alt="Profile preview"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full object-cover border-2 border-[#9B6CFF]/50"
              />
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="min-h-[36px] px-3 rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs font-medium text-[#141916] dark:text-[#F4F5FF]"
                >
                  Upload photo
                </button>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                {profileAvatarDataUrl && (
                  <button
                    type="button"
                    onClick={() => onUpdateProfile({ profileAvatarDataUrl: '' })}
                    className="block text-[11px] text-[#5A625D] dark:text-[#9EA7C7] hover:underline"
                  >
                    Reset to default avatar
                  </button>
                )}
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Greeting name
              </label>
              <input
                type="text"
                maxLength={40}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder="Xavier"
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E7E4] dark:border-[#242D47]">
              <button type="button" onClick={() => setEditingProfile(false)} className="min-h-[40px] px-4 rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]">Cancel</button>
              <button type="submit" className="min-h-[40px] px-4 rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] text-sm font-semibold">Save</button>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Habit Modal */}
      {editingHabit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveForm}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 shadow-xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                {isNewHabit ? 'Create habit' : 'Edit habit'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingHabit(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-[#5A625D] dark:text-[#9EA7C7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Habit title
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.titleMax}
                  value={editingHabit.title}
                  onChange={(e) => setEditingHabit({ ...editingHabit, title: e.target.value })}
                  placeholder="Read 20 pages"
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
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
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
                  >
                    {HABIT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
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
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                    Duration (min)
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
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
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
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {DAY_LABELS.map((label, idx) => {
                  const selected = editingHabit.frequencyDays.includes(idx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        const next = selected
                          ? editingHabit.frequencyDays.filter((d) => d !== idx)
                          : [...editingHabit.frequencyDays, idx].sort();
                        setEditingHabit({ ...editingHabit, frequencyDays: next });
                      }}
                      className={`min-h-[38px] rounded-lg text-xs font-medium border ${
                        selected
                          ? 'bg-[#1F5E45] dark:bg-[#9B6CFF] border-[#1F5E45] dark:border-[#9B6CFF] text-white dark:text-[#090B14]'
                          : 'border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E4E7E4] dark:border-[#242D47]">
              <button
                type="button"
                onClick={() => setEditingHabit(null)}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14]"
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
