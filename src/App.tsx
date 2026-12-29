import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addDays, endOfMonth, startOfMonth, subDays } from 'date-fns';
import {
  clearAccessToken,
  connectGoogleCalendar,
} from './lib/firebase';
import {
  exportWorkspaceBackup,
  loadLocalWorkspace,
  LOCAL_USER_ID,
  parseWorkspaceBackup,
  saveLocalWorkspace,
} from './lib/localStore';
import {
  clearImportedAppleEvents,
  deleteGroceryItem,
  deleteHabit,
  deleteMealPlanEntry,
  deleteMealRecipe,
  deletePrepTask,
  deleteReminder,
  deleteReward,
  deleteRoutine,
  deleteWorkout,
  logWorkoutSession,
  makeId,
  redeemRewardAtomic,
  replaceGroceryItems,
  saveGroceryItem,
  saveHabit,
  saveImportedAppleEvents,
  saveMealPlanEntry,
  saveMealRecipe,
  savePrepTask,
  saveReminder,
  saveReward,
  saveRoutine,
  saveWorkout,
  toggleHabitCompletion,
  toggleMealPrepped,
  togglePrepTaskCompleted,
  updateUserSettings,
} from './lib/dataService';
import {
  CalendarAuthError,
  deleteGoogleEvent,
  listGoogleCalendars,
  listGoogleEvents,
  upsertGoogleRecurringEvent,
} from './lib/googleCalendar';
import {
  downloadIcsFile,
  generateAppleCalendarIcs,
  parseAppleIcsFile,
} from './lib/icsCalendar';
import { computeOverallStreak, dateKey } from './lib/streaks';
import { currentHHMM, sendBrowserNotification } from './lib/notifications';
import {
  CustomReward,
  GoogleCalendarEvent,
  GoogleCalendarListItem,
  GroceryItem,
  Habit,
  HabitLog,
  ImportedCalendarEvent,
  MealPlanEntry,
  MealRecipe,
  NavTab,
  PrepTask,
  ReminderRule,
  RewardRedemption,
  Routine,
  ThemeMode,
  UserSettings,
  WorkoutLog,
  WorkoutRoutine,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/AppShell';
import { TodayView } from './components/TodayView';
import { CalendarView } from './components/CalendarView';
import { RoutinesView } from './components/RoutinesView';
import { WorkoutsView } from './components/WorkoutsView';
import { MealsView } from './components/MealsView';
import { AnalyticsView } from './components/AnalyticsView';
import { RewardsView } from './components/RewardsView';
import { RemindersView } from './components/RemindersView';
import { ConfirmDialog } from './components/ConfirmDialog';

interface SyncConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  action: () => Promise<void>;
}

function resolveDarkMode(theme: ThemeMode): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function HabitlyApp() {
  const initialData = useMemo(() => loadLocalWorkspace(), []);

  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('habitly_theme') as ThemeMode | null;
      return saved === 'light' || saved === 'dark' || saved === 'system'
        ? saved
        : initialData.settings.theme;
    } catch {
      return initialData.settings.theme;
    }
  });
  const [resolvedDark, setResolvedDark] = useState(() => resolveDarkMode(theme));

  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [settings, setSettings] = useState<UserSettings>(initialData.settings);
  const [habits, setHabits] = useState<Habit[]>(initialData.habits);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>(initialData.habitLogs);
  const [routines, setRoutines] = useState<Routine[]>(initialData.routines);
  const [workouts, setWorkouts] = useState<WorkoutRoutine[]>(initialData.workouts);
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLog[]>(initialData.workoutLogs);
  const [rewards, setRewards] = useState<CustomReward[]>(initialData.rewards);
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>(initialData.redemptions);
  const [reminders, setReminders] = useState<ReminderRule[]>(initialData.reminders);
  const [appleEvents, setAppleEvents] = useState<ImportedCalendarEvent[]>(initialData.appleEvents);
  const [meals, setMeals] = useState<MealRecipe[]>(initialData.meals);
  const [mealPlans, setMealPlans] = useState<MealPlanEntry[]>(initialData.mealPlans);
  const [prepTasks, setPrepTasks] = useState<PrepTask[]>(initialData.prepTasks);
  const [groceryItems, setGroceryItems] = useState<GroceryItem[]>(initialData.groceryItems);

  const [googleCalendars, setGoogleCalendars] = useState<GoogleCalendarListItem[]>([]);
  const [googleEvents, setGoogleEvents] = useState<GoogleCalendarEvent[]>([]);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  const [toast, setToast] = useState<{ title: string; body: string } | null>(null);
  const [syncConfirm, setSyncConfirm] = useState<SyncConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const firedRemindersRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((title: string, body: string) => {
    setToast({ title, body });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Apply dark mode class cleanly
  useEffect(() => {
    const apply = () => {
      const dark = resolveDarkMode(theme);
      setResolvedDark(dark);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    try {
      localStorage.setItem('habitly_theme', theme);
    } catch {
      // ignore storage errors
    }
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  // Optional Google Calendar loader
  const loadGoogleCalendarData = useCallback(
    async (token: string, calendarId: string, monthDate: Date = new Date()) => {
      setGoogleLoading(true);
      setGoogleError(null);
      try {
        const cals = await listGoogleCalendars(token);
        setGoogleCalendars(cals);
        const targetId = calendarId || cals.find((c) => c.primary)?.id || 'primary';
        const minIso = subDays(startOfMonth(monthDate), 7).toISOString();
        const maxIso = addDays(endOfMonth(monthDate), 7).toISOString();
        const evs = await listGoogleEvents(token, targetId, minIso, maxIso);
        setGoogleEvents(evs);
      } catch (err) {
        if (err instanceof CalendarAuthError) {
          clearAccessToken();
          setGoogleToken(null);
          setGoogleError('Google Calendar session expired. Click Connect Google to refresh.');
        } else {
          setGoogleError(err instanceof Error ? err.message : 'Unable to load Google Calendar.');
        }
      } finally {
        setGoogleLoading(false);
      }
    },
    []
  );

  // Local reminder ticker while app is open
  useEffect(() => {
    const checkReminders = () => {
      const now = new Date();
      const hhmm = currentHHMM(now);
      const dow = now.getDay();
      const dayStamp = now.toISOString().slice(0, 10);

      const fire = (id: string, title: string, body: string) => {
        const key = `${dayStamp}_${id}_${hhmm}`;
        if (firedRemindersRef.current.has(key)) return;
        firedRemindersRef.current.add(key);
        showToast(title, body);
        if (settings.notificationsEnabled) {
          sendBrowserNotification(title, body);
        }
      };

      if (settings.dailySummaryTime === hhmm) {
        fire('summary', 'Daily habit check-in', 'Review your habits, routines, and workouts for today.');
      }
      for (const h of habits) {
        if (
          !h.archived &&
          h.reminderEnabled &&
          h.reminderTime === hhmm &&
          (h.frequencyDays.length === 0 || h.frequencyDays.includes(dow))
        ) {
          fire(`h_${h.id}`, h.title, h.description || `Time for your ${h.durationMinutes}-minute habit.`);
        }
      }
      for (const r of routines) {
        if (
          r.reminderEnabled &&
          r.startTime === hhmm &&
          (r.daysOfWeek.length === 0 || r.daysOfWeek.includes(dow))
        ) {
          fire(`r_${r.id}`, r.title, `Starting your ${r.timeOfDay} routine.`);
        }
      }
      for (const w of workouts) {
        if (
          w.reminderEnabled &&
          w.scheduledTime === hhmm &&
          (w.scheduledDays.length === 0 || w.scheduledDays.includes(dow))
        ) {
          fire(`w_${w.id}`, `Workout: ${w.title}`, `${w.durationMinutes} min session scheduled now.`);
        }
      }
      for (const rem of reminders) {
        if (
          rem.enabled &&
          rem.time === hhmm &&
          (rem.daysOfWeek.length === 0 || rem.daysOfWeek.includes(dow))
        ) {
          fire(`rem_${rem.id}`, rem.title, rem.message || 'Scheduled reminder from Habitly.');
        }
      }
    };

    const interval = setInterval(checkReminders, 30_000);
    return () => clearInterval(interval);
  }, [settings, habits, routines, workouts, reminders, showToast]);

  const handleConnectGoogle = async () => {
    try {
      const token = await connectGoogleCalendar();
      setGoogleToken(token);
      await loadGoogleCalendarData(token, settings.selectedGoogleCalendarId || 'primary');
      showToast('Google Calendar connected', 'Your calendar events are now synced.');
    } catch (err) {
      showToast(
        'Google Calendar not connected',
        err instanceof Error ? err.message : 'Pop-up was closed or this origin is not authorized yet.'
      );
    }
  };

  const handleToggleTheme = async () => {
    const next: ThemeMode = resolvedDark ? 'light' : 'dark';
    setTheme(next);
    const updated = await updateUserSettings(LOCAL_USER_ID, settings, { theme: next });
    setSettings(updated);
  };

  const handleExportBackup = () => {
    exportWorkspaceBackup(loadLocalWorkspace());
    showToast('Backup exported', 'Saved habitly-backup.json to your Downloads folder.');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const restored = parseWorkspaceBackup(text);
      saveLocalWorkspace(restored);
      setSettings(restored.settings);
      setHabits(restored.habits);
      setHabitLogs(restored.habitLogs);
      setRoutines(restored.routines);
      setWorkouts(restored.workouts);
      setWorkoutLogs(restored.workoutLogs);
      setRewards(restored.rewards);
      setRedemptions(restored.redemptions);
      setReminders(restored.reminders);
      setAppleEvents(restored.appleEvents);
      setMeals(restored.meals);
      setMealPlans(restored.mealPlans);
      setPrepTasks(restored.prepTasks);
      setGroceryItems(restored.groceryItems);
      setTheme(restored.settings.theme);
      showToast('Backup restored', `Loaded ${restored.habits.length} habits and your full history.`);
    } catch {
      showToast('Restore failed', 'Please choose a valid Habitly JSON backup file.');
    }
  };

  const overallStreak = useMemo(
    () => computeOverallStreak(habits, habitLogs),
    [habits, habitLogs]
  );

  // CRUD handlers (100% local)
  const handleSaveHabit = async (habit: Habit) => {
    const saved = await saveHabit(LOCAL_USER_ID, habit);
    setHabits((prev) => {
      const idx = prev.findIndex((h) => h.id === saved.id);
      return idx >= 0 ? prev.map((h) => (h.id === saved.id ? saved : h)) : [...prev, saved];
    });
    showToast('Habit saved', `"${saved.title}" is updated.`);
  };

  const handleDeleteHabit = async (habitId: string) => {
    await deleteHabit(LOCAL_USER_ID, habitId);
    setHabits((prev) => prev.filter((h) => h.id !== habitId));
    showToast('Habit deleted', 'Removed from your active habit list.');
  };

  const handleToggleHabit = async (habit: Habit, dateStr: string, completed: boolean) => {
    const res = await toggleHabitCompletion(LOCAL_USER_ID, habit, dateStr, completed, settings);
    setSettings(res.settings);
    setHabitLogs((prev) => {
      const idx = prev.findIndex((l) => l.id === res.log.id);
      return idx >= 0 ? prev.map((l) => (l.id === res.log.id ? res.log : l)) : [...prev, res.log];
    });
    if (completed) {
      showToast('Habit completed', `+${habit.pointsReward} points earned for "${habit.title}".`);
    }
  };

  const handleAddStarterHabits = async () => {
    const starters: Omit<Habit, 'id'>[] = [
      {
        ownerId: LOCAL_USER_ID,
        title: 'Drink 500ml water on waking',
        description: 'Hydrate before coffee or screens',
        category: 'health',
        frequencyDays: [0, 1, 2, 3, 4, 5, 6],
        reminderTime: '07:15',
        reminderEnabled: true,
        durationMinutes: 5,
        pointsReward: 10,
        color: '#1F5E45',
        routineId: '',
        googleEventId: '',
        archived: false,
      },
      {
        ownerId: LOCAL_USER_ID,
        title: '20 minutes focused reading',
        description: 'Non-fiction or technical book',
        category: 'learning',
        frequencyDays: [0, 1, 2, 3, 4, 5, 6],
        reminderTime: '08:00',
        reminderEnabled: true,
        durationMinutes: 20,
        pointsReward: 20,
        color: '#B45309',
        routineId: '',
        googleEventId: '',
        archived: false,
      },
      {
        ownerId: LOCAL_USER_ID,
        title: 'Evening walk outside',
        description: 'Unplugged decompress walk',
        category: 'mindfulness',
        frequencyDays: [1, 2, 3, 4, 5],
        reminderTime: '18:30',
        reminderEnabled: true,
        durationMinutes: 25,
        pointsReward: 25,
        color: '#4F46E5',
        routineId: '',
        googleEventId: '',
        archived: false,
      },
    ];
    for (const st of starters) {
      await handleSaveHabit({ ...st, id: makeId('habit') });
    }
  };

  const handleSaveRoutine = async (routine: Routine) => {
    const saved = await saveRoutine(LOCAL_USER_ID, routine);
    setRoutines((prev) => {
      const idx = prev.findIndex((r) => r.id === saved.id);
      return idx >= 0 ? prev.map((r) => (r.id === saved.id ? saved : r)) : [...prev, saved];
    });
    showToast('Routine saved', `"${saved.title}" is ready.`);
  };

  const handleDeleteRoutine = async (routineId: string) => {
    await deleteRoutine(LOCAL_USER_ID, routineId);
    setRoutines((prev) => prev.filter((r) => r.id !== routineId));
  };

  const handleAddStarterRoutine = async () => {
    const activeIds = habits.filter((h) => !h.archived).slice(0, 3).map((h) => h.id);
    await handleSaveRoutine({
      id: makeId('routine'),
      ownerId: LOCAL_USER_ID,
      title: 'Morning Grounding',
      description: 'Start the day calm and intentional before checking messages.',
      timeOfDay: 'morning',
      startTime: '07:15',
      reminderEnabled: true,
      daysOfWeek: [1, 2, 3, 4, 5],
      habitIds: activeIds,
      bonusPoints: 30,
      googleEventId: '',
    });
  };

  const handleSaveWorkout = async (workout: WorkoutRoutine) => {
    const saved = await saveWorkout(LOCAL_USER_ID, workout);
    setWorkouts((prev) => {
      const idx = prev.findIndex((w) => w.id === saved.id);
      return idx >= 0 ? prev.map((w) => (w.id === saved.id ? saved : w)) : [...prev, saved];
    });
    showToast('Workout saved', `"${saved.title}" updated.`);
  };

  const handleDeleteWorkout = async (workoutId: string) => {
    await deleteWorkout(LOCAL_USER_ID, workoutId);
    setWorkouts((prev) => prev.filter((w) => w.id !== workoutId));
  };

  const handleLogWorkout = async (log: WorkoutLog) => {
    const res = await logWorkoutSession(LOCAL_USER_ID, log, settings);
    setWorkoutLogs((prev) => [res.log, ...prev]);
    setSettings(res.settings);
    showToast('Workout logged', `+${res.log.pointsAwarded} points earned.`);
  };

  const handleAddStarterWorkout = async () => {
    await handleSaveWorkout({
      id: makeId('workout'),
      ownerId: LOCAL_USER_ID,
      title: 'Full Body Kettlebell',
      description: 'Balanced strength and conditioning circuit.',
      focus: 'full_body',
      scheduledDays: [1, 3, 5],
      scheduledTime: '07:30',
      durationMinutes: 40,
      reminderEnabled: true,
      pointsReward: 50,
      exercises: [
        { name: 'Kettlebell Goblet Squat', sets: 3, reps: '12', restSeconds: 60, notes: '' },
        { name: 'Single-Arm Row', sets: 3, reps: '10 / side', restSeconds: 45, notes: '' },
        { name: 'Push-Ups', sets: 3, reps: '12', restSeconds: 45, notes: '' },
        { name: 'Forearm Plank', sets: 3, reps: '45 sec', restSeconds: 45, notes: '' },
      ],
      googleEventId: '',
    });
  };

  const handleSaveReward = async (reward: CustomReward) => {
    const saved = await saveReward(LOCAL_USER_ID, reward);
    setRewards((prev) => {
      const idx = prev.findIndex((r) => r.id === saved.id);
      return idx >= 0 ? prev.map((r) => (r.id === saved.id ? saved : r)) : [...prev, saved];
    });
  };

  const handleDeleteReward = async (rewardId: string) => {
    await deleteReward(LOCAL_USER_ID, rewardId);
    setRewards((prev) => prev.filter((r) => r.id !== rewardId));
  };

  const handleRedeemReward = async (reward: CustomReward) => {
    const res = await redeemRewardAtomic(LOCAL_USER_ID, reward, settings);
    setRewards((prev) => prev.map((r) => (r.id === res.reward.id ? res.reward : r)));
    setRedemptions((prev) => [res.redemption, ...prev]);
    setSettings(res.settings);
    showToast('Reward redeemed', `Enjoy "${res.reward.title}"!`);
  };

  const handleAddStarterRewards = async () => {
    const items: Omit<CustomReward, 'id'>[] = [
      {
        ownerId: LOCAL_USER_ID,
        title: 'Specialty Coffee Outing',
        description: 'Grab a pour-over from your favorite local cafe.',
        costPoints: 150,
        category: 'treat',
        streakRequirement: 0,
        repeatable: true,
        redeemedCount: 0,
        lastRedeemedAt: '',
      },
      {
        ownerId: LOCAL_USER_ID,
        title: 'Guilt-Free Movie Night',
        description: 'Uninterrupted evening film and snacks.',
        costPoints: 300,
        category: 'leisure',
        streakRequirement: 3,
        repeatable: true,
        redeemedCount: 0,
        lastRedeemedAt: '',
      },
      {
        ownerId: LOCAL_USER_ID,
        title: 'New Training Gear',
        description: 'Upgrade shoes, mat, or workout apparel.',
        costPoints: 1200,
        category: 'gear',
        streakRequirement: 14,
        repeatable: false,
        redeemedCount: 0,
        lastRedeemedAt: '',
      },
    ];
    for (const item of items) {
      await handleSaveReward({ ...item, id: makeId('reward') });
    }
  };

  const handleSaveReminder = async (rem: ReminderRule) => {
    const saved = await saveReminder(LOCAL_USER_ID, rem);
    setReminders((prev) => {
      const idx = prev.findIndex((r) => r.id === saved.id);
      return idx >= 0 ? prev.map((r) => (r.id === saved.id ? saved : r)) : [...prev, saved];
    });
  };

  const handleDeleteReminder = async (reminderId: string) => {
    await deleteReminder(LOCAL_USER_ID, reminderId);
    setReminders((prev) => prev.filter((r) => r.id !== reminderId));
  };

  const handleUpdateNotificationSettings = async (enabled: boolean, summaryTime: string) => {
    const updated = await updateUserSettings(LOCAL_USER_ID, settings, {
      notificationsEnabled: enabled,
      dailySummaryTime: summaryTime,
    });
    setSettings(updated);
    showToast('Reminder settings saved', `Daily check-in set for ${summaryTime}.`);
  };

  // Meal planner & prep handlers
  const handleSaveMealRecipe = async (recipe: MealRecipe) => {
    const saved = await saveMealRecipe(recipe);
    setMeals((prev) => {
      const idx = prev.findIndex((m) => m.id === saved.id);
      return idx >= 0 ? prev.map((m) => (m.id === saved.id ? saved : m)) : [...prev, saved];
    });
    showToast('Recipe saved', `"${saved.title}" added to your library.`);
  };

  const handleDeleteMealRecipe = async (mealId: string) => {
    await deleteMealRecipe(mealId);
    setMeals((prev) => prev.filter((m) => m.id !== mealId));
    showToast('Recipe deleted', 'Removed from your saved recipes.');
  };

  const handleSaveMealPlanEntry = async (entry: MealPlanEntry) => {
    const saved = await saveMealPlanEntry(entry);
    setMealPlans((prev) => {
      const idx = prev.findIndex((p) => p.id === saved.id);
      return idx >= 0 ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved];
    });
    showToast('Meal saved', `"${saved.title}" scheduled on ${saved.date}.`);
  };

  const handleDeleteMealPlanEntry = async (entryId: string) => {
    await deleteMealPlanEntry(entryId);
    setMealPlans((prev) => prev.filter((p) => p.id !== entryId));
  };

  const handleToggleMealPrepped = async (entry: MealPlanEntry, prepped: boolean) => {
    const res = await toggleMealPrepped(entry, prepped, settings);
    setMealPlans((prev) => prev.map((p) => (p.id === res.entry.id ? res.entry : p)));
    setSettings(res.settings);
    if (prepped && entry.pointsReward > 0) {
      showToast('Meal prepped', `+${entry.pointsReward} points earned for "${entry.title}".`);
    }
  };

  const handleSavePrepTask = async (task: PrepTask) => {
    const saved = await savePrepTask(task);
    setPrepTasks((prev) => {
      const idx = prev.findIndex((t) => t.id === saved.id);
      return idx >= 0 ? prev.map((t) => (t.id === saved.id ? saved : t)) : [...prev, saved];
    });
  };

  const handleDeletePrepTask = async (taskId: string) => {
    await deletePrepTask(taskId);
    setPrepTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  const handleTogglePrepTask = async (task: PrepTask, completed: boolean) => {
    const res = await togglePrepTaskCompleted(task, completed, settings);
    setPrepTasks((prev) => prev.map((t) => (t.id === res.task.id ? res.task : t)));
    setSettings(res.settings);
    if (completed && task.pointsReward > 0) {
      showToast('Prep complete', `+${task.pointsReward} points earned for "${task.title}".`);
    }
  };

  const handleSaveGroceryItem = async (item: GroceryItem) => {
    const saved = await saveGroceryItem(item);
    setGroceryItems((prev) => {
      const idx = prev.findIndex((g) => g.id === saved.id);
      return idx >= 0 ? prev.map((g) => (g.id === saved.id ? saved : g)) : [...prev, saved];
    });
  };

  const handleReplaceGroceryItems = async (items: GroceryItem[]) => {
    const saved = await replaceGroceryItems(items);
    setGroceryItems(saved);
  };

  const handleDeleteGroceryItem = async (itemId: string) => {
    await deleteGroceryItem(itemId);
    setGroceryItems((prev) => prev.filter((g) => g.id !== itemId));
  };

  const handleLoadStarterMealWeek = async (weekStartDate: Date) => {
    const weekStartKey = dateKey(weekStartDate);
    const starterRecipes: MealRecipe[] = [
      {
        id: makeId('meal'),
        ownerId: LOCAL_USER_ID,
        title: 'Greek Yogurt Berry Oats',
        slot: 'breakfast',
        calories: 420,
        proteinGrams: 28,
        carbsGrams: 52,
        fatGrams: 11,
        prepMinutes: 10,
        servings: 2,
        ingredients: ['Rolled oats', 'Greek yogurt', 'Blueberries', 'Chia seeds', 'Honey'],
        notes: 'Overnight jars stay fresh for 3 days.',
      },
      {
        id: makeId('meal'),
        ownerId: LOCAL_USER_ID,
        title: 'Salmon & Quinoa Prep Bowl',
        slot: 'lunch',
        calories: 590,
        proteinGrams: 42,
        carbsGrams: 48,
        fatGrams: 24,
        prepMinutes: 25,
        servings: 3,
        ingredients: ['Salmon fillets', 'Quinoa', 'Broccoli florets', 'Lemon', 'Olive oil'],
        notes: 'Roast salmon and broccoli on one sheet pan.',
      },
      {
        id: makeId('meal'),
        ownerId: LOCAL_USER_ID,
        title: 'Herb Chicken & Sweet Potato',
        slot: 'dinner',
        calories: 560,
        proteinGrams: 46,
        carbsGrams: 50,
        fatGrams: 18,
        prepMinutes: 30,
        servings: 3,
        ingredients: ['Chicken breast', 'Sweet potatoes', 'Green beans', 'Garlic powder', 'Olive oil'],
        notes: 'Slice chicken evenly before roasting.',
      },
      {
        id: makeId('meal'),
        ownerId: LOCAL_USER_ID,
        title: 'Apple & Almond Butter',
        slot: 'snack',
        calories: 240,
        proteinGrams: 6,
        carbsGrams: 26,
        fatGrams: 14,
        prepMinutes: 5,
        servings: 1,
        ingredients: ['Apples', 'Almond butter'],
        notes: 'Easy grab-and-go afternoon fuel.',
      },
    ];

    for (const r of starterRecipes) {
      await handleSaveMealRecipe(r);
    }

    const planDays = [0, 1, 2, 3]; // Mon-Thu
    const createdPlans: MealPlanEntry[] = [];
    for (const offset of planDays) {
      const dayStr = dateKey(addDays(weekStartDate, offset));
      for (const r of starterRecipes) {
        const entry: MealPlanEntry = {
          id: makeId('mplan'),
          ownerId: LOCAL_USER_ID,
          date: dayStr,
          slot: r.slot,
          mealId: r.id,
          title: r.title,
          calories: r.calories,
          proteinGrams: r.proteinGrams,
          carbsGrams: r.carbsGrams,
          fatGrams: r.fatGrams,
          prepMinutes: r.prepMinutes,
          ingredients: [...r.ingredients],
          notes: r.notes,
          prepped: false,
          pointsReward: 15,
        };
        await saveMealPlanEntry(entry);
        createdPlans.push(entry);
      }
    }
    setMealPlans((prev) => [...prev, ...createdPlans]);

    const starterPrepTasks: PrepTask[] = [
      {
        id: makeId('prep'),
        ownerId: LOCAL_USER_ID,
        title: 'Wash, chop veggies & cook quinoa',
        weekStart: weekStartKey,
        scheduledDay: 0,
        scheduledTime: '14:30',
        durationMinutes: 45,
        notes: 'Prep broccoli, green beans, sweet potatoes, and quinoa base.',
        completed: false,
        pointsReward: 30,
        googleEventId: '',
      },
      {
        id: makeId('prep'),
        ownerId: LOCAL_USER_ID,
        title: 'Roast proteins & portion containers',
        weekStart: weekStartKey,
        scheduledDay: 0,
        scheduledTime: '15:30',
        durationMinutes: 50,
        notes: 'Bake salmon and herb chicken; assemble 4 days of bowls and oat jars.',
        completed: false,
        pointsReward: 35,
        googleEventId: '',
      },
    ];
    for (const t of starterPrepTasks) {
      await handleSavePrepTask(t);
    }

    const existingWeekLower = new Set(
      groceryItems.filter((g) => g.weekStart === weekStartKey).map((g) => g.name.toLowerCase())
    );
    const allIngredients = new Set<string>();
    for (const r of starterRecipes) {
      for (const ing of r.ingredients) {
        if (!existingWeekLower.has(ing.toLowerCase())) {
          allIngredients.add(ing);
        }
      }
    }
    const newGroceries: GroceryItem[] = [...allIngredients].map((name) => ({
      id: makeId('groc'),
      ownerId: LOCAL_USER_ID,
      weekStart: weekStartKey,
      name,
      checked: false,
      custom: false,
    }));
    const mergedGroceries = [...groceryItems, ...newGroceries];
    await replaceGroceryItems(mergedGroceries);
    setGroceryItems(mergedGroceries);

    showToast('Starter meal week loaded', 'Added 4 recipes, 4 days of meals, 2 prep tasks, and your grocery list.');
  };

  // Apple Calendar .ics export & import
  const handleExportAppleIcs = () => {
    const ics = generateAppleCalendarIcs({ habits, routines, workouts, prepTasks });
    downloadIcsFile(ics, 'habitly-schedule.ics');
    showToast('Apple Calendar file ready', 'Open habitly-schedule.ics to add events to Apple Calendar.');
  };

  const handleImportAppleIcs = async (file: File) => {
    const text = await file.text();
    const parsed = parseAppleIcsFile(text, LOCAL_USER_ID);
    if (parsed.length === 0) {
      showToast('No events found', 'That .ics file did not contain valid calendar events.');
      return;
    }
    const saved = await saveImportedAppleEvents(LOCAL_USER_ID, parsed);
    setAppleEvents((prev) => [...prev, ...saved]);
    showToast('Apple Calendar imported', `Added ${saved.length} events to your built-in calendar.`);
  };

  const handleClearAppleEvents = async () => {
    await clearImportedAppleEvents(LOCAL_USER_ID);
    setAppleEvents([]);
    showToast('Imported events cleared', 'Removed all imported .ics events from Habitly.');
  };

  // Optional Google Calendar mutating actions — require confirmation dialog
  const requireGoogleToken = () => {
    if (!googleToken) {
      handleConnectGoogle();
      return false;
    }
    return true;
  };

  const requestSyncRoutineToGoogle = (routine: Routine) => {
    if (!requireGoogleToken()) return;
    const calId = settings.selectedGoogleCalendarId || 'primary';
    setSyncConfirm({
      title: 'Sync routine to Google Calendar?',
      description: `Create or update a recurring Google Calendar event for "${routine.title}" at ${routine.startTime} on your selected calendar.`,
      confirmLabel: 'Sync event',
      action: async () => {
        const ev = await upsertGoogleRecurringEvent(googleToken!, calId, {
          summary: routine.title,
          description: routine.description || `Habitly ${routine.timeOfDay} routine`,
          startTime: routine.startTime,
          durationMinutes: 30,
          daysOfWeek: routine.daysOfWeek,
          reminderMinutes: routine.reminderEnabled ? 10 : 0,
          existingEventId: routine.googleEventId || undefined,
        });
        await handleSaveRoutine({ ...routine, googleEventId: ev.id });
        await loadGoogleCalendarData(googleToken!, calId);
        showToast('Synced to Google Calendar', `"${routine.title}" is now on your calendar.`);
      },
    });
  };

  const requestSyncWorkoutToGoogle = (workout: WorkoutRoutine) => {
    if (!requireGoogleToken()) return;
    const calId = settings.selectedGoogleCalendarId || 'primary';
    setSyncConfirm({
      title: 'Sync workout to Google Calendar?',
      description: `Create or update a recurring Google Calendar event for "Workout: ${workout.title}" (${workout.durationMinutes} min at ${workout.scheduledTime}).`,
      confirmLabel: 'Sync workout',
      action: async () => {
        const exList = workout.exercises
          .slice(0, 12)
          .map((e) => `${e.name}: ${e.sets}x${e.reps}`)
          .join('\n');
        const ev = await upsertGoogleRecurringEvent(googleToken!, calId, {
          summary: `Workout: ${workout.title}`,
          description: [workout.description, exList].filter(Boolean).join('\n\n'),
          startTime: workout.scheduledTime,
          durationMinutes: workout.durationMinutes,
          daysOfWeek: workout.scheduledDays,
          reminderMinutes: workout.reminderEnabled ? 15 : 0,
          existingEventId: workout.googleEventId || undefined,
        });
        await handleSaveWorkout({ ...workout, googleEventId: ev.id });
        await loadGoogleCalendarData(googleToken!, calId);
        showToast('Workout synced', `"${workout.title}" added to Google Calendar.`);
      },
    });
  };

  const requestSyncPrepToGoogle = (task: PrepTask) => {
    if (!requireGoogleToken()) return;
    const calId = settings.selectedGoogleCalendarId || 'primary';
    setSyncConfirm({
      title: 'Sync meal prep to Google Calendar?',
      description: `Create or update a recurring Google Calendar event for "Meal Prep: ${task.title}" (${task.durationMinutes} min at ${task.scheduledTime}).`,
      confirmLabel: 'Sync prep task',
      action: async () => {
        const ev = await upsertGoogleRecurringEvent(googleToken!, calId, {
          summary: `Meal Prep: ${task.title}`,
          description: task.notes || 'Habitly weekly meal prep session',
          startTime: task.scheduledTime,
          durationMinutes: task.durationMinutes,
          daysOfWeek: [task.scheduledDay],
          reminderMinutes: 15,
          existingEventId: task.googleEventId || undefined,
        });
        await handleSavePrepTask({ ...task, googleEventId: ev.id });
        await loadGoogleCalendarData(googleToken!, calId);
        showToast('Prep task synced', `"${task.title}" added to Google Calendar.`);
      },
    });
  };

  const requestSyncAllToGoogle = () => {
    if (!requireGoogleToken()) return;
    const activeHabitsCount = habits.filter((h) => !h.archived).length;
    const totalCount = activeHabitsCount + routines.length + workouts.length;
    if (totalCount === 0) {
      showToast('Nothing to sync', 'Create a habit, routine, or workout first.');
      return;
    }
    const calId = settings.selectedGoogleCalendarId || 'primary';
    setSyncConfirm({
      title: `Sync ${totalCount} items to Google Calendar?`,
      description: `This will create or update recurring events for ${activeHabitsCount} habit(s), ${routines.length} routine(s), and ${workouts.length} workout(s) in your selected Google Calendar.`,
      confirmLabel: 'Sync all',
      action: async () => {
        for (const h of habits.filter((x) => !x.archived)) {
          const ev = await upsertGoogleRecurringEvent(googleToken!, calId, {
            summary: h.title,
            description: h.description || `Habitly habit · +${h.pointsReward} pts`,
            startTime: h.reminderTime || '08:00',
            durationMinutes: h.durationMinutes,
            daysOfWeek: h.frequencyDays,
            reminderMinutes: h.reminderEnabled ? 5 : 0,
            existingEventId: h.googleEventId || undefined,
          });
          await handleSaveHabit({ ...h, googleEventId: ev.id });
        }
        for (const r of routines) {
          const ev = await upsertGoogleRecurringEvent(googleToken!, calId, {
            summary: r.title,
            description: r.description || `Habitly ${r.timeOfDay} routine`,
            startTime: r.startTime,
            durationMinutes: 30,
            daysOfWeek: r.daysOfWeek,
            reminderMinutes: r.reminderEnabled ? 10 : 0,
            existingEventId: r.googleEventId || undefined,
          });
          await handleSaveRoutine({ ...r, googleEventId: ev.id });
        }
        for (const w of workouts) {
          const ev = await upsertGoogleRecurringEvent(googleToken!, calId, {
            summary: `Workout: ${w.title}`,
            description: w.description || 'Habitly workout session',
            startTime: w.scheduledTime,
            durationMinutes: w.durationMinutes,
            daysOfWeek: w.scheduledDays,
            reminderMinutes: w.reminderEnabled ? 15 : 0,
            existingEventId: w.googleEventId || undefined,
          });
          await handleSaveWorkout({ ...w, googleEventId: ev.id });
        }
        await loadGoogleCalendarData(googleToken!, calId);
        showToast('Schedule synced', `Synced ${totalCount} items with Google Calendar.`);
      },
    });
  };

  const requestDeleteGoogleEvent = (ev: GoogleCalendarEvent) => {
    if (!googleToken) return;
    const calId = settings.selectedGoogleCalendarId || 'primary';
    setSyncConfirm({
      title: 'Delete Google Calendar event?',
      description: `Permanently remove "${ev.summary || 'Untitled event'}" from your Google Calendar? This cannot be undone.`,
      confirmLabel: 'Delete event',
      destructive: true,
      action: async () => {
        await deleteGoogleEvent(googleToken, calId, ev.id);
        setGoogleEvents((prev) => prev.filter((x) => x.id !== ev.id));
        showToast('Event deleted', 'Removed from Google Calendar.');
      },
    });
  };

  const handleSelectGoogleCalendar = async (calId: string) => {
    const updated = await updateUserSettings(LOCAL_USER_ID, settings, {
      selectedGoogleCalendarId: calId,
    });
    setSettings(updated);
    if (googleToken) {
      await loadGoogleCalendarData(googleToken, calId);
    }
  };

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      pointsBalance={settings.pointsBalance}
      resolvedDark={resolvedDark}
      onToggleTheme={handleToggleTheme}
      onExportBackup={handleExportBackup}
      onImportBackup={handleImportBackup}
      googleConnected={Boolean(googleToken)}
      toast={toast}
      onDismissToast={() => setToast(null)}
    >
      {activeTab === 'today' && (
        <TodayView
          userId={LOCAL_USER_ID}
          habits={habits}
          habitLogs={habitLogs}
          routines={routines}
          workouts={workouts}
          workoutLogs={workoutLogs}
          mealPlans={mealPlans}
          pointsBalance={settings.pointsBalance}
          currentStreak={overallStreak.currentPerfectStreak}
          onToggleHabit={handleToggleHabit}
          onSaveHabit={handleSaveHabit}
          onDeleteHabit={handleDeleteHabit}
          onAddStarterHabits={handleAddStarterHabits}
          onNavigateTab={setActiveTab}
        />
      )}

      {activeTab === 'calendar' && (
        <CalendarView
          habits={habits}
          habitLogs={habitLogs}
          routines={routines}
          workouts={workouts}
          googleToken={googleToken}
          googleCalendars={googleCalendars}
          selectedGoogleCalendarId={settings.selectedGoogleCalendarId || 'primary'}
          googleEvents={googleEvents}
          googleLoading={googleLoading}
          googleError={googleError}
          appleEvents={appleEvents}
          onReconnectGoogle={handleConnectGoogle}
          onSelectGoogleCalendar={handleSelectGoogleCalendar}
          onRefreshGoogleEvents={(month) => {
            if (googleToken) {
              loadGoogleCalendarData(
                googleToken,
                settings.selectedGoogleCalendarId || 'primary',
                month
              );
            }
          }}
          onSyncAllToGoogle={requestSyncAllToGoogle}
          onDeleteGoogleEvent={requestDeleteGoogleEvent}
          onExportAppleIcs={handleExportAppleIcs}
          onImportAppleIcs={handleImportAppleIcs}
          onClearAppleEvents={handleClearAppleEvents}
        />
      )}

      {activeTab === 'routines' && (
        <RoutinesView
          userId={LOCAL_USER_ID}
          routines={routines}
          habits={habits}
          habitLogs={habitLogs}
          onSaveRoutine={handleSaveRoutine}
          onDeleteRoutine={handleDeleteRoutine}
          onToggleHabit={handleToggleHabit}
          onSyncRoutineToGoogle={requestSyncRoutineToGoogle}
          onExportAppleIcs={handleExportAppleIcs}
          onAddStarterRoutine={handleAddStarterRoutine}
        />
      )}

      {activeTab === 'workouts' && (
        <WorkoutsView
          userId={LOCAL_USER_ID}
          workouts={workouts}
          workoutLogs={workoutLogs}
          onSaveWorkout={handleSaveWorkout}
          onDeleteWorkout={handleDeleteWorkout}
          onLogWorkout={handleLogWorkout}
          onSyncWorkoutToGoogle={requestSyncWorkoutToGoogle}
          onAddStarterWorkout={handleAddStarterWorkout}
        />
      )}

      {activeTab === 'meals' && (
        <MealsView
          userId={LOCAL_USER_ID}
          meals={meals}
          mealPlans={mealPlans}
          prepTasks={prepTasks}
          groceryItems={groceryItems}
          onSaveMealRecipe={handleSaveMealRecipe}
          onDeleteMealRecipe={handleDeleteMealRecipe}
          onSaveMealPlanEntry={handleSaveMealPlanEntry}
          onDeleteMealPlanEntry={handleDeleteMealPlanEntry}
          onToggleMealPrepped={handleToggleMealPrepped}
          onSavePrepTask={handleSavePrepTask}
          onDeletePrepTask={handleDeletePrepTask}
          onTogglePrepTask={handleTogglePrepTask}
          onSaveGroceryItem={handleSaveGroceryItem}
          onReplaceGroceryItems={handleReplaceGroceryItems}
          onDeleteGroceryItem={handleDeleteGroceryItem}
          onLoadStarterMealWeek={handleLoadStarterMealWeek}
          onSyncPrepToGoogle={requestSyncPrepToGoogle}
          onExportAppleIcs={handleExportAppleIcs}
          onNotify={showToast}
        />
      )}

      {activeTab === 'analytics' && (
        <AnalyticsView
          habits={habits}
          habitLogs={habitLogs}
          workoutLogs={workoutLogs}
          totalPointsEarned={settings.totalPointsEarned}
          resolvedDark={resolvedDark}
        />
      )}

      {activeTab === 'rewards' && (
        <RewardsView
          userId={LOCAL_USER_ID}
          pointsBalance={settings.pointsBalance}
          totalPointsEarned={settings.totalPointsEarned}
          currentStreak={overallStreak.currentPerfectStreak}
          rewards={rewards}
          redemptions={redemptions}
          onSaveReward={handleSaveReward}
          onDeleteReward={handleDeleteReward}
          onRedeemReward={handleRedeemReward}
          onAddStarterRewards={handleAddStarterRewards}
        />
      )}

      {activeTab === 'reminders' && (
        <RemindersView
          userId={LOCAL_USER_ID}
          notificationsEnabled={settings.notificationsEnabled}
          dailySummaryTime={settings.dailySummaryTime || '08:00'}
          reminders={reminders}
          habits={habits}
          routines={routines}
          workouts={workouts}
          onUpdateNotificationSettings={handleUpdateNotificationSettings}
          onSaveReminder={handleSaveReminder}
          onDeleteReminder={handleDeleteReminder}
          onTriggerTestToast={showToast}
        />
      )}

      <ConfirmDialog
        open={Boolean(syncConfirm)}
        title={syncConfirm?.title || ''}
        description={syncConfirm?.description || ''}
        confirmLabel={syncConfirm?.confirmLabel || 'Confirm'}
        destructive={syncConfirm?.destructive}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setSyncConfirm(null);
        }}
        onConfirm={async () => {
          if (!syncConfirm) return;
          setConfirmBusy(true);
          try {
            await syncConfirm.action();
          } catch (err) {
            if (err instanceof CalendarAuthError) {
              clearAccessToken();
              setGoogleToken(null);
            }
            showToast('Calendar sync error', err instanceof Error ? err.message : 'Please try again.');
          } finally {
            setConfirmBusy(false);
            setSyncConfirm(null);
          }
        }}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HabitlyApp />
    </ErrorBoundary>
  );
}
