import {
  CalendarEventItem,
  CustomReward,
  DailyHealthLog,
  ExerciseItem,
  GradeGoal,
  GroceryItem,
  Habit,
  HabitLog,
  ImportedCalendarEvent,
  LIMITS,
  MealPlanEntry,
  MealRecipe,
  MoodRating,
  PrepTask,
  ReadingGoal,
  ReminderRule,
  RewardRedemption,
  Routine,
  StudyBlock,
  StudySessionLog,
  UserSettings,
  WorkoutLog,
  WorkoutRoutine,
} from '../types';
import {
  loadLocalWorkspace,
  LOCAL_USER_ID,
  LocalWorkspaceData,
  saveLocalWorkspace,
} from './localStore';

export function makeId(prefix = 'item'): string {
  const clean = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14) + Date.now().toString(36);
  return `${clean}_${rand}`;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number.isFinite(val) ? Math.round(val) : min));
}

function cleanDays(days: number[]): number[] {
  return [...new Set(days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
}

function cleanHHMM(time: string, fallback = '08:00'): string {
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return time;
  return fallback;
}

function cleanOptionalHHMM(time: string): string {
  if (!time) return '';
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : '';
}

function cleanColor(color: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#1F5E45';
}

function updateStore(mutator: (data: LocalWorkspaceData) => LocalWorkspaceData): LocalWorkspaceData {
  const next = mutator(loadLocalWorkspace());
  saveLocalWorkspace(next);
  return next;
}

export async function ensureUserSettings(): Promise<UserSettings> {
  return loadLocalWorkspace().settings;
}

export async function updateUserSettings(
  _userId: string,
  current: UserSettings,
  patch: Partial<Omit<UserSettings, 'ownerId'>>
): Promise<UserSettings> {
  const next: UserSettings = {
    ownerId: LOCAL_USER_ID,
    displayName: (patch.displayName ?? current.displayName).slice(0, LIMITS.displayNameMax),
    email: (patch.email ?? current.email).slice(0, LIMITS.emailMax),
    theme: patch.theme ?? current.theme,
    pointsBalance: clamp(patch.pointsBalance ?? current.pointsBalance, 0, 10000000),
    totalPointsEarned: clamp(patch.totalPointsEarned ?? current.totalPointsEarned, 0, 10000000),
    notificationsEnabled: patch.notificationsEnabled ?? current.notificationsEnabled,
    dailySummaryTime: cleanHHMM(patch.dailySummaryTime ?? current.dailySummaryTime, '08:00'),
    selectedGoogleCalendarId: (
      patch.selectedGoogleCalendarId ?? current.selectedGoogleCalendarId
    ).slice(0, 200),
    googleSyncEnabled: patch.googleSyncEnabled ?? current.googleSyncEnabled,
    appleCalendarLabel: (patch.appleCalendarLabel ?? current.appleCalendarLabel).slice(0, 120),
    weekStartsOn: (patch.weekStartsOn ?? current.weekStartsOn) === 1 ? 1 : 0,
    profileAvatarDataUrl: patch.profileAvatarDataUrl ?? current.profileAvatarDataUrl,
  };
  updateStore((data) => ({ ...data, settings: next }));
  return next;
}

export async function saveHabit(_userId: string, habit: Habit): Promise<Habit> {
  const clean: Habit = {
    ...habit,
    ownerId: LOCAL_USER_ID,
    title: habit.title.trim().slice(0, LIMITS.titleMax) || 'Untitled habit',
    description: habit.description.trim().slice(0, LIMITS.descMax),
    frequencyDays: cleanDays(habit.frequencyDays),
    reminderTime: cleanOptionalHHMM(habit.reminderTime),
    durationMinutes: clamp(habit.durationMinutes, 1, 480),
    pointsReward: clamp(habit.pointsReward, 1, 500),
    color: cleanColor(habit.color),
    routineId: (habit.routineId || '').slice(0, 128),
    googleEventId: (habit.googleEventId || '').slice(0, 256),
  };
  updateStore((data) => {
    const idx = data.habits.findIndex((h) => h.id === clean.id);
    const habits =
      idx >= 0 ? data.habits.map((h) => (h.id === clean.id ? clean : h)) : [...data.habits, clean];
    return { ...data, habits };
  });
  return clean;
}

export async function deleteHabit(_userId: string, habitId: string): Promise<void> {
  updateStore((data) => ({
    ...data,
    habits: data.habits.filter((h) => h.id !== habitId),
  }));
}

export async function toggleHabitCompletion(
  _userId: string,
  habit: Habit,
  date: string,
  completed: boolean,
  currentSettings: UserSettings
): Promise<{ log: HabitLog; settings: UserSettings }> {
  const logId = `${habit.id}_${date}`;
  const completedAt = completed ? new Date().toISOString().slice(0, 40) : '';
  let resultingLog: HabitLog = {
    id: logId,
    ownerId: LOCAL_USER_ID,
    habitId: habit.id,
    date,
    completed,
    pointsAwarded: completed ? clamp(habit.pointsReward, 0, 500) : 0,
    completedAt,
  };
  let resultingSettings: UserSettings = currentSettings;

  updateStore((data) => {
    const existing = data.habitLogs.find((l) => l.id === logId);
    const prevPoints = existing ? Number(existing.pointsAwarded) || 0 : 0;
    const nextPoints = completed ? clamp(habit.pointsReward, 0, 500) : 0;
    const delta = nextPoints - prevPoints;

    resultingLog = {
      id: logId,
      ownerId: LOCAL_USER_ID,
      habitId: habit.id,
      date,
      completed,
      pointsAwarded: nextPoints,
      completedAt,
    };

    const newBalance = clamp(data.settings.pointsBalance + delta, 0, 10000000);
    const newTotal = clamp(
      data.settings.totalPointsEarned + (delta > 0 ? delta : 0),
      0,
      10000000
    );
    resultingSettings = {
      ...data.settings,
      pointsBalance: newBalance,
      totalPointsEarned: newTotal,
    };

    const habitLogs = existing
      ? data.habitLogs.map((l) => (l.id === logId ? resultingLog : l))
      : [...data.habitLogs, resultingLog];

    return {
      ...data,
      habitLogs,
      settings: resultingSettings,
    };
  });

  return { log: resultingLog, settings: resultingSettings };
}

export async function saveRoutine(_userId: string, routine: Routine): Promise<Routine> {
  const clean: Routine = {
    ...routine,
    ownerId: LOCAL_USER_ID,
    title: routine.title.trim().slice(0, LIMITS.titleMax) || 'Daily routine',
    description: routine.description.trim().slice(0, LIMITS.descMax),
    startTime: cleanHHMM(routine.startTime, '07:00'),
    daysOfWeek: cleanDays(routine.daysOfWeek),
    habitIds: routine.habitIds.slice(0, LIMITS.maxRoutineHabits),
    bonusPoints: clamp(routine.bonusPoints, 0, 1000),
    googleEventId: (routine.googleEventId || '').slice(0, 256),
  };
  updateStore((data) => {
    const idx = data.routines.findIndex((r) => r.id === clean.id);
    const routines =
      idx >= 0
        ? data.routines.map((r) => (r.id === clean.id ? clean : r))
        : [...data.routines, clean];
    return { ...data, routines };
  });
  return clean;
}

export async function deleteRoutine(_userId: string, routineId: string): Promise<void> {
  updateStore((data) => ({
    ...data,
    routines: data.routines.filter((r) => r.id !== routineId),
  }));
}

function sanitizeExercises(exercises: ExerciseItem[]): ExerciseItem[] {
  return exercises.slice(0, LIMITS.maxExercises).map((ex) => ({
    name: (ex.name || 'Exercise').trim().slice(0, 80),
    sets: clamp(ex.sets, 1, 50),
    reps: (ex.reps || '10').trim().slice(0, 30),
    restSeconds: clamp(ex.restSeconds, 0, 600),
    notes: (ex.notes || '').trim().slice(0, 160),
  }));
}

export async function saveWorkout(
  _userId: string,
  workout: WorkoutRoutine
): Promise<WorkoutRoutine> {
  const clean: WorkoutRoutine = {
    ...workout,
    ownerId: LOCAL_USER_ID,
    title: workout.title.trim().slice(0, LIMITS.titleMax) || 'Workout',
    description: workout.description.trim().slice(0, LIMITS.workoutDescMax),
    scheduledDays: cleanDays(workout.scheduledDays),
    scheduledTime: cleanHHMM(workout.scheduledTime, '07:30'),
    durationMinutes: clamp(workout.durationMinutes, 5, 300),
    pointsReward: clamp(workout.pointsReward, 1, 1000),
    exercises: sanitizeExercises(workout.exercises),
    googleEventId: (workout.googleEventId || '').slice(0, 256),
  };
  updateStore((data) => {
    const idx = data.workouts.findIndex((w) => w.id === clean.id);
    const workouts =
      idx >= 0
        ? data.workouts.map((w) => (w.id === clean.id ? clean : w))
        : [...data.workouts, clean];
    return { ...data, workouts };
  });
  return clean;
}

export async function deleteWorkout(_userId: string, workoutId: string): Promise<void> {
  updateStore((data) => ({
    ...data,
    workouts: data.workouts.filter((w) => w.id !== workoutId),
  }));
}

export async function logWorkoutSession(
  _userId: string,
  log: WorkoutLog,
  currentSettings: UserSettings
): Promise<{ log: WorkoutLog; settings: UserSettings }> {
  const clean: WorkoutLog = {
    ...log,
    ownerId: LOCAL_USER_ID,
    workoutTitle: log.workoutTitle.trim().slice(0, LIMITS.titleMax) || 'Workout',
    durationMinutes: clamp(log.durationMinutes, 1, 300),
    completedExercises: clamp(log.completedExercises, 0, 30),
    totalExercises: clamp(log.totalExercises, 0, 30),
    pointsAwarded: clamp(log.pointsAwarded, 0, 1000),
    notes: log.notes.trim().slice(0, LIMITS.notesMax),
  };
  let resultingSettings = currentSettings;
  updateStore((data) => {
    const newBalance = clamp(data.settings.pointsBalance + clean.pointsAwarded, 0, 10000000);
    const newTotal = clamp(data.settings.totalPointsEarned + clean.pointsAwarded, 0, 10000000);
    resultingSettings = {
      ...data.settings,
      pointsBalance: newBalance,
      totalPointsEarned: newTotal,
    };
    return {
      ...data,
      workoutLogs: [clean, ...data.workoutLogs],
      settings: resultingSettings,
    };
  });
  return { log: clean, settings: resultingSettings };
}

export async function saveReward(_userId: string, reward: CustomReward): Promise<CustomReward> {
  const clean: CustomReward = {
    ...reward,
    ownerId: LOCAL_USER_ID,
    title: reward.title.trim().slice(0, LIMITS.titleMax) || 'Reward',
    description: reward.description.trim().slice(0, LIMITS.descMax),
    costPoints: clamp(reward.costPoints, 1, 100000),
    streakRequirement: clamp(reward.streakRequirement, 0, 3650),
    redeemedCount: clamp(reward.redeemedCount, 0, 10000),
    lastRedeemedAt: (reward.lastRedeemedAt || '').slice(0, 40),
  };
  updateStore((data) => {
    const idx = data.rewards.findIndex((r) => r.id === clean.id);
    const rewards =
      idx >= 0
        ? data.rewards.map((r) => (r.id === clean.id ? clean : r))
        : [...data.rewards, clean];
    return { ...data, rewards };
  });
  return clean;
}

export async function deleteReward(_userId: string, rewardId: string): Promise<void> {
  updateStore((data) => ({
    ...data,
    rewards: data.rewards.filter((r) => r.id !== rewardId),
  }));
}

export async function redeemRewardAtomic(
  _userId: string,
  reward: CustomReward,
  currentSettings: UserSettings
): Promise<{
  reward: CustomReward;
  redemption: RewardRedemption;
  settings: UserSettings;
}> {
  if (currentSettings.pointsBalance < reward.costPoints) {
    throw new Error('Not enough points to redeem this reward yet.');
  }
  const nowIso = new Date().toISOString().slice(0, 40);
  const updatedReward: CustomReward = {
    ...reward,
    redeemedCount: reward.redeemedCount + 1,
    lastRedeemedAt: nowIso,
  };
  const redemption: RewardRedemption = {
    id: makeId('redeem'),
    ownerId: LOCAL_USER_ID,
    rewardId: reward.id,
    rewardTitle: reward.title.slice(0, LIMITS.titleMax),
    pointsSpent: reward.costPoints,
    redeemedAt: nowIso,
  };
  let resultingSettings = currentSettings;
  updateStore((data) => {
    const newBalance = clamp(data.settings.pointsBalance - reward.costPoints, 0, 10000000);
    resultingSettings = { ...data.settings, pointsBalance: newBalance };
    return {
      ...data,
      rewards: data.rewards.map((r) => (r.id === reward.id ? updatedReward : r)),
      redemptions: [redemption, ...data.redemptions],
      settings: resultingSettings,
    };
  });
  return { reward: updatedReward, redemption, settings: resultingSettings };
}

export async function saveReminder(_userId: string, reminder: ReminderRule): Promise<ReminderRule> {
  const clean: ReminderRule = {
    ...reminder,
    ownerId: LOCAL_USER_ID,
    title: reminder.title.trim().slice(0, LIMITS.titleMax) || 'Reminder',
    message: reminder.message.trim().slice(0, LIMITS.messageMax),
    time: cleanHHMM(reminder.time, '08:00'),
    daysOfWeek: cleanDays(reminder.daysOfWeek),
    sourceId: (reminder.sourceId || '').slice(0, 128),
  };
  updateStore((data) => {
    const idx = data.reminders.findIndex((r) => r.id === clean.id);
    const reminders =
      idx >= 0
        ? data.reminders.map((r) => (r.id === clean.id ? clean : r))
        : [...data.reminders, clean];
    return { ...data, reminders };
  });
  return clean;
}

export async function deleteReminder(_userId: string, reminderId: string): Promise<void> {
  updateStore((data) => ({
    ...data,
    reminders: data.reminders.filter((r) => r.id !== reminderId),
  }));
}

export async function saveImportedAppleEvents(
  _userId: string,
  events: Omit<ImportedCalendarEvent, 'id'>[]
): Promise<ImportedCalendarEvent[]> {
  const saved: ImportedCalendarEvent[] = events.slice(0, 100).map((ev) => ({
    ...ev,
    id: makeId('apple'),
    ownerId: LOCAL_USER_ID,
    source: 'apple_ics',
  }));
  updateStore((data) => ({
    ...data,
    appleEvents: [...data.appleEvents, ...saved],
  }));
  return saved;
}

export async function clearImportedAppleEvents(_userId: string): Promise<void> {
  updateStore((data) => ({ ...data, appleEvents: [] }));
}

// MEALS, MEAL PLANS, PREP TASKS & GROCERY LIST
function cleanIngredients(list: string[]): string[] {
  return list
    .map((item) => item.trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, 40);
}

export async function saveMealRecipe(recipe: MealRecipe): Promise<MealRecipe> {
  const clean: MealRecipe = {
    ...recipe,
    ownerId: LOCAL_USER_ID,
    title: recipe.title.trim().slice(0, LIMITS.titleMax) || 'Meal',
    calories: clamp(recipe.calories, 0, 5000),
    proteinGrams: clamp(recipe.proteinGrams, 0, 500),
    carbsGrams: clamp(recipe.carbsGrams, 0, 500),
    fatGrams: clamp(recipe.fatGrams, 0, 500),
    prepMinutes: clamp(recipe.prepMinutes, 0, 480),
    servings: clamp(recipe.servings, 1, 20),
    ingredients: cleanIngredients(recipe.ingredients),
    notes: recipe.notes.trim().slice(0, LIMITS.notesMax),
  };
  updateStore((data) => {
    const idx = data.meals.findIndex((m) => m.id === clean.id);
    const meals =
      idx >= 0 ? data.meals.map((m) => (m.id === clean.id ? clean : m)) : [...data.meals, clean];
    return { ...data, meals };
  });
  return clean;
}

export async function deleteMealRecipe(mealId: string): Promise<void> {
  updateStore((data) => ({
    ...data,
    meals: data.meals.filter((m) => m.id !== mealId),
  }));
}

export async function saveMealPlanEntry(entry: MealPlanEntry): Promise<MealPlanEntry> {
  const clean: MealPlanEntry = {
    ...entry,
    ownerId: LOCAL_USER_ID,
    title: entry.title.trim().slice(0, LIMITS.titleMax) || 'Meal',
    calories: clamp(entry.calories, 0, 5000),
    proteinGrams: clamp(entry.proteinGrams, 0, 500),
    carbsGrams: clamp(entry.carbsGrams, 0, 500),
    fatGrams: clamp(entry.fatGrams, 0, 500),
    prepMinutes: clamp(entry.prepMinutes, 0, 480),
    ingredients: cleanIngredients(entry.ingredients),
    notes: entry.notes.trim().slice(0, LIMITS.notesMax),
    pointsReward: clamp(entry.pointsReward, 0, 500),
  };
  updateStore((data) => {
    const idx = data.mealPlans.findIndex((p) => p.id === clean.id);
    const mealPlans =
      idx >= 0
        ? data.mealPlans.map((p) => (p.id === clean.id ? clean : p))
        : [...data.mealPlans, clean];
    return { ...data, mealPlans };
  });
  return clean;
}

export async function deleteMealPlanEntry(entryId: string): Promise<void> {
  updateStore((data) => ({
    ...data,
    mealPlans: data.mealPlans.filter((p) => p.id !== entryId),
  }));
}

export async function toggleMealPrepped(
  entry: MealPlanEntry,
  prepped: boolean,
  currentSettings: UserSettings
): Promise<{ entry: MealPlanEntry; settings: UserSettings }> {
  const delta = prepped ? entry.pointsReward : -entry.pointsReward;
  const updatedEntry: MealPlanEntry = { ...entry, prepped };
  let resultingSettings = currentSettings;

  updateStore((data) => {
    const newBalance = clamp(data.settings.pointsBalance + delta, 0, 10000000);
    const newTotal = clamp(
      data.settings.totalPointsEarned + (delta > 0 ? delta : 0),
      0,
      10000000
    );
    resultingSettings = {
      ...data.settings,
      pointsBalance: newBalance,
      totalPointsEarned: newTotal,
    };
    return {
      ...data,
      mealPlans: data.mealPlans.map((p) => (p.id === entry.id ? updatedEntry : p)),
      settings: resultingSettings,
    };
  });

  return { entry: updatedEntry, settings: resultingSettings };
}

export async function savePrepTask(task: PrepTask): Promise<PrepTask> {
  const clean: PrepTask = {
    ...task,
    ownerId: LOCAL_USER_ID,
    title: task.title.trim().slice(0, LIMITS.titleMax) || 'Prep task',
    scheduledDay: clamp(task.scheduledDay, 0, 6),
    scheduledTime: cleanHHMM(task.scheduledTime, '15:00'),
    durationMinutes: clamp(task.durationMinutes, 5, 480),
    notes: task.notes.trim().slice(0, LIMITS.descMax),
    pointsReward: clamp(task.pointsReward, 0, 500),
    googleEventId: (task.googleEventId || '').slice(0, 256),
  };
  updateStore((data) => {
    const idx = data.prepTasks.findIndex((t) => t.id === clean.id);
    const prepTasks =
      idx >= 0
        ? data.prepTasks.map((t) => (t.id === clean.id ? clean : t))
        : [...data.prepTasks, clean];
    return { ...data, prepTasks };
  });
  return clean;
}

export async function deletePrepTask(taskId: string): Promise<void> {
  updateStore((data) => ({
    ...data,
    prepTasks: data.prepTasks.filter((t) => t.id !== taskId),
  }));
}

export async function togglePrepTaskCompleted(
  task: PrepTask,
  completed: boolean,
  currentSettings: UserSettings
): Promise<{ task: PrepTask; settings: UserSettings }> {
  const delta = completed ? task.pointsReward : -task.pointsReward;
  const updatedTask: PrepTask = { ...task, completed };
  let resultingSettings = currentSettings;

  updateStore((data) => {
    const newBalance = clamp(data.settings.pointsBalance + delta, 0, 10000000);
    const newTotal = clamp(
      data.settings.totalPointsEarned + (delta > 0 ? delta : 0),
      0,
      10000000
    );
    resultingSettings = {
      ...data.settings,
      pointsBalance: newBalance,
      totalPointsEarned: newTotal,
    };
    return {
      ...data,
      prepTasks: data.prepTasks.map((t) => (t.id === task.id ? updatedTask : t)),
      settings: resultingSettings,
    };
  });

  return { task: updatedTask, settings: resultingSettings };
}

export async function saveGroceryItem(item: GroceryItem): Promise<GroceryItem> {
  const clean: GroceryItem = {
    ...item,
    ownerId: LOCAL_USER_ID,
    name: item.name.trim().slice(0, 100),
  };
  updateStore((data) => {
    const idx = data.groceryItems.findIndex((g) => g.id === clean.id);
    const groceryItems =
      idx >= 0
        ? data.groceryItems.map((g) => (g.id === clean.id ? clean : g))
        : [...data.groceryItems, clean];
    return { ...data, groceryItems };
  });
  return clean;
}

export async function replaceGroceryItems(items: GroceryItem[]): Promise<GroceryItem[]> {
  updateStore((data) => ({ ...data, groceryItems: items }));
  return items;
}

export async function deleteGroceryItem(itemId: string): Promise<void> {
  updateStore((data) => ({
    ...data,
    groceryItems: data.groceryItems.filter((g) => g.id !== itemId),
  }));
}

// FUTURE EVENTS (SCHOOL / HOME)
export async function saveCalendarEvent(event: CalendarEventItem): Promise<CalendarEventItem> {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(event.date)
    ? event.date
    : new Date().toISOString().slice(0, 10);
  const clean: CalendarEventItem = {
    ...event,
    ownerId: LOCAL_USER_ID,
    title: event.title.trim().slice(0, LIMITS.titleMax) || 'Event',
    date: cleanDate,
    time: event.allDay ? '' : cleanHHMM(event.time, '09:00'),
    endTime: event.allDay ? '' : cleanOptionalHHMM(event.endTime),
    allDay: Boolean(event.allDay),
    category: event.category === 'home' ? 'home' : 'school',
    notes: event.notes.trim().slice(0, LIMITS.descMax),
  };
  updateStore((data) => {
    const idx = data.events.findIndex((e) => e.id === clean.id);
    const events =
      idx >= 0
        ? data.events.map((e) => (e.id === clean.id ? clean : e))
        : [...data.events, clean];
    return { ...data, events };
  });
  return clean;
}

export async function deleteCalendarEvent(eventId: string): Promise<void> {
  updateStore((data) => ({
    ...data,
    events: data.events.filter((e) => e.id !== eventId),
  }));
}

// DAILY HEALTH & WELLNESS LOGS
function clampRating(val: number, fallback: MoodRating = 3): MoodRating {
  const n = Math.round(Number(val));
  if (n >= 1 && n <= 5) return n as MoodRating;
  return fallback;
}

export function createDefaultHealthLog(date: string): DailyHealthLog {
  return {
    date,
    ownerId: LOCAL_USER_ID,
    sleepHours: 0,
    sleepQuality: 3,
    bedTime: '22:30',
    wakeTime: '06:30',
    waterMl: 0,
    waterGoalMl: 2500,
    steps: 0,
    stepsGoal: 8000,
    activeMinutes: 0,
    activeMinutesGoal: 45,
    movementNotes: '',
    energy: 3,
    mood: 3,
    stress: 2,
    checkInDone: false,
    checkInNotes: '',
    updatedAt: '',
  };
}

export async function saveDailyHealthLog(log: DailyHealthLog): Promise<DailyHealthLog> {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(log.date)
    ? log.date
    : new Date().toISOString().slice(0, 10);
  const sleepRaw = Number(log.sleepHours);
  const sleepHours = Number.isFinite(sleepRaw)
    ? Math.max(0, Math.min(24, Math.round(sleepRaw * 10) / 10))
    : 0;
  const clean: DailyHealthLog = {
    date: cleanDate,
    ownerId: LOCAL_USER_ID,
    sleepHours,
    sleepQuality: clampRating(log.sleepQuality, 3),
    bedTime: cleanOptionalHHMM(log.bedTime) || '22:30',
    wakeTime: cleanOptionalHHMM(log.wakeTime) || '06:30',
    waterMl: clamp(log.waterMl, 0, 20000),
    waterGoalMl: clamp(log.waterGoalMl || 2500, 500, 10000),
    steps: clamp(log.steps, 0, 200000),
    stepsGoal: clamp(log.stepsGoal || 8000, 1000, 50000),
    activeMinutes: clamp(log.activeMinutes, 0, 1440),
    activeMinutesGoal: clamp(log.activeMinutesGoal || 45, 10, 480),
    movementNotes: (log.movementNotes || '').trim().slice(0, LIMITS.descMax),
    energy: clampRating(log.energy, 3),
    mood: clampRating(log.mood, 3),
    stress: clampRating(log.stress, 2),
    checkInDone: Boolean(log.checkInDone),
    checkInNotes: (log.checkInNotes || '').trim().slice(0, LIMITS.notesMax),
    updatedAt: new Date().toISOString().slice(0, 40),
  };
  updateStore((data) => {
    const idx = data.healthLogs.findIndex((h) => h.date === clean.date);
    const healthLogs =
      idx >= 0
        ? data.healthLogs.map((h) => (h.date === clean.date ? clean : h))
        : [...data.healthLogs, clean];
    return { ...data, healthLogs };
  });
  return clean;
}

// STUDY ROUTINES, FOCUS SESSIONS, READING & GRADE GOALS
export async function saveStudyBlock(block: StudyBlock): Promise<StudyBlock> {
  const clean: StudyBlock = {
    ...block,
    ownerId: LOCAL_USER_ID,
    title: block.title.trim().slice(0, LIMITS.titleMax) || 'Study block',
    subject: block.subject.trim().slice(0, 60) || 'General',
    startTime: cleanHHMM(block.startTime, '16:00'),
    durationMinutes: clamp(block.durationMinutes, 5, 360),
    daysOfWeek: cleanDays(block.daysOfWeek),
    completedDates: Array.isArray(block.completedDates) ? block.completedDates : [],
    pointsReward: clamp(block.pointsReward, 0, 500),
    notes: block.notes.trim().slice(0, LIMITS.descMax),
  };
  updateStore((data) => {
    const idx = data.studyBlocks.findIndex((b) => b.id === clean.id);
    const studyBlocks =
      idx >= 0
        ? data.studyBlocks.map((b) => (b.id === clean.id ? clean : b))
        : [...data.studyBlocks, clean];
    return { ...data, studyBlocks };
  });
  return clean;
}

export async function deleteStudyBlock(blockId: string): Promise<void> {
  updateStore((data) => ({
    ...data,
    studyBlocks: data.studyBlocks.filter((b) => b.id !== blockId),
  }));
}

export async function toggleStudyBlockCompleted(
  block: StudyBlock,
  dateStr: string,
  completed: boolean,
  currentSettings: UserSettings
): Promise<{ block: StudyBlock; settings: UserSettings }> {
  const set = new Set(block.completedDates);
  const wasDone = set.has(dateStr);
  if (completed) set.add(dateStr);
  else set.delete(dateStr);
  const updatedBlock: StudyBlock = { ...block, completedDates: [...set].sort() };
  const delta = completed === wasDone ? 0 : completed ? block.pointsReward : -block.pointsReward;
  let resultingSettings = currentSettings;

  updateStore((data) => {
    const newBalance = clamp(data.settings.pointsBalance + delta, 0, 10000000);
    const newTotal = clamp(
      data.settings.totalPointsEarned + (delta > 0 ? delta : 0),
      0,
      10000000
    );
    resultingSettings = {
      ...data.settings,
      pointsBalance: newBalance,
      totalPointsEarned: newTotal,
    };
    return {
      ...data,
      studyBlocks: data.studyBlocks.map((b) => (b.id === block.id ? updatedBlock : b)),
      settings: resultingSettings,
    };
  });
  return { block: updatedBlock, settings: resultingSettings };
}

export async function logStudySession(
  session: StudySessionLog,
  currentSettings: UserSettings
): Promise<{ session: StudySessionLog; settings: UserSettings }> {
  const clean: StudySessionLog = {
    ...session,
    ownerId: LOCAL_USER_ID,
    subject: session.subject.trim().slice(0, 60) || 'General study',
    durationMinutes: clamp(session.durationMinutes, 1, 360),
    pointsAwarded: clamp(session.pointsAwarded, 0, 500),
    completedAt: new Date().toISOString().slice(0, 40),
  };
  let resultingSettings = currentSettings;
  updateStore((data) => {
    const newBalance = clamp(data.settings.pointsBalance + clean.pointsAwarded, 0, 10000000);
    const newTotal = clamp(data.settings.totalPointsEarned + clean.pointsAwarded, 0, 10000000);
    resultingSettings = {
      ...data.settings,
      pointsBalance: newBalance,
      totalPointsEarned: newTotal,
    };
    return {
      ...data,
      studySessions: [clean, ...data.studySessions],
      settings: resultingSettings,
    };
  });
  return { session: clean, settings: resultingSettings };
}

export async function saveReadingGoal(goal: ReadingGoal): Promise<ReadingGoal> {
  const targetPages = clamp(goal.targetPages, 1, 10000);
  const clean: ReadingGoal = {
    ...goal,
    ownerId: LOCAL_USER_ID,
    title: goal.title.trim().slice(0, LIMITS.titleMax) || 'Book',
    author: goal.author.trim().slice(0, 80),
    currentPage: clamp(goal.currentPage, 0, targetPages),
    targetPages,
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(goal.dueDate) ? goal.dueDate : '',
    notes: goal.notes.trim().slice(0, LIMITS.descMax),
  };
  updateStore((data) => {
    const idx = data.readingGoals.findIndex((g) => g.id === clean.id);
    const readingGoals =
      idx >= 0
        ? data.readingGoals.map((g) => (g.id === clean.id ? clean : g))
        : [...data.readingGoals, clean];
    return { ...data, readingGoals };
  });
  return clean;
}

export async function deleteReadingGoal(goalId: string): Promise<void> {
  updateStore((data) => ({
    ...data,
    readingGoals: data.readingGoals.filter((g) => g.id !== goalId),
  }));
}

export async function saveGradeGoal(goal: GradeGoal): Promise<GradeGoal> {
  const clean: GradeGoal = {
    ...goal,
    ownerId: LOCAL_USER_ID,
    subject: goal.subject.trim().slice(0, 80) || 'Subject',
    currentGrade: Math.max(0, Math.min(100, Math.round(Number(goal.currentGrade) || 0))),
    targetGrade: Math.max(0, Math.min(100, Math.round(Number(goal.targetGrade) || 0))),
    examDate: /^\d{4}-\d{2}-\d{2}$/.test(goal.examDate) ? goal.examDate : '',
    notes: goal.notes.trim().slice(0, LIMITS.descMax),
  };
  updateStore((data) => {
    const idx = data.gradeGoals.findIndex((g) => g.id === clean.id);
    const gradeGoals =
      idx >= 0
        ? data.gradeGoals.map((g) => (g.id === clean.id ? clean : g))
        : [...data.gradeGoals, clean];
    return { ...data, gradeGoals };
  });
  return clean;
}

export async function deleteGradeGoal(goalId: string): Promise<void> {
  updateStore((data) => ({
    ...data,
    gradeGoals: data.gradeGoals.filter((g) => g.id !== goalId),
  }));
}
