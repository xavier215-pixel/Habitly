import {
  CalendarEventItem,
  CustomReward,
  DailyHealthLog,
  GradeGoal,
  GroceryItem,
  Habit,
  HabitLog,
  ImportedCalendarEvent,
  MealPlanEntry,
  MealRecipe,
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

export const LOCAL_USER_ID = 'local-user';
const STORAGE_KEY = 'habitly_local_data_v1';

export interface LocalWorkspaceData {
  version: number;
  settings: UserSettings;
  habits: Habit[];
  habitLogs: HabitLog[];
  routines: Routine[];
  workouts: WorkoutRoutine[];
  workoutLogs: WorkoutLog[];
  rewards: CustomReward[];
  redemptions: RewardRedemption[];
  reminders: ReminderRule[];
  appleEvents: ImportedCalendarEvent[];
  meals: MealRecipe[];
  mealPlans: MealPlanEntry[];
  prepTasks: PrepTask[];
  groceryItems: GroceryItem[];
  events: CalendarEventItem[];
  healthLogs: DailyHealthLog[];
  studyBlocks: StudyBlock[];
  studySessions: StudySessionLog[];
  readingGoals: ReadingGoal[];
  gradeGoals: GradeGoal[];
}

export function createDefaultSettings(): UserSettings {
  let savedTheme: UserSettings['theme'] = 'dark';
  try {
    const t = localStorage.getItem('habitly_theme');
    if (t === 'light' || t === 'dark' || t === 'system') savedTheme = t;
  } catch {
    // ignore
  }
  return {
    ownerId: LOCAL_USER_ID,
    displayName: 'Local Workspace',
    email: 'Stored on this Mac',
    theme: savedTheme,
    pointsBalance: 0,
    totalPointsEarned: 0,
    notificationsEnabled: false,
    dailySummaryTime: '08:00',
    selectedGoogleCalendarId: 'primary',
    googleSyncEnabled: false,
    appleCalendarLabel: '',
    weekStartsOn: 0,
  };
}

export function createEmptyWorkspace(): LocalWorkspaceData {
  return {
    version: 1,
    settings: createDefaultSettings(),
    habits: [],
    habitLogs: [],
    routines: [],
    workouts: [],
    workoutLogs: [],
    rewards: [],
    redemptions: [],
    reminders: [],
    appleEvents: [],
    meals: [],
    mealPlans: [],
    prepTasks: [],
    groceryItems: [],
    events: [],
    healthLogs: [],
    studyBlocks: [],
    studySessions: [],
    readingGoals: [],
    gradeGoals: [],
  };
}

export function loadLocalWorkspace(): LocalWorkspaceData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyWorkspace();
    const parsed = JSON.parse(raw) as Partial<LocalWorkspaceData>;
    const defaults = createEmptyWorkspace();
    return {
      version: 1,
      settings: { ...defaults.settings, ...(parsed.settings || {}), ownerId: LOCAL_USER_ID },
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
      habitLogs: Array.isArray(parsed.habitLogs) ? parsed.habitLogs : [],
      routines: Array.isArray(parsed.routines) ? parsed.routines : [],
      workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],
      workoutLogs: Array.isArray(parsed.workoutLogs) ? parsed.workoutLogs : [],
      rewards: Array.isArray(parsed.rewards) ? parsed.rewards : [],
      redemptions: Array.isArray(parsed.redemptions) ? parsed.redemptions : [],
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      appleEvents: Array.isArray(parsed.appleEvents) ? parsed.appleEvents : [],
      meals: Array.isArray(parsed.meals) ? parsed.meals : [],
      mealPlans: Array.isArray(parsed.mealPlans) ? parsed.mealPlans : [],
      prepTasks: Array.isArray(parsed.prepTasks) ? parsed.prepTasks : [],
      groceryItems: Array.isArray(parsed.groceryItems) ? parsed.groceryItems : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
      healthLogs: Array.isArray(parsed.healthLogs) ? parsed.healthLogs : [],
      studyBlocks: Array.isArray(parsed.studyBlocks) ? parsed.studyBlocks : [],
      studySessions: Array.isArray(parsed.studySessions) ? parsed.studySessions : [],
      readingGoals: Array.isArray(parsed.readingGoals) ? parsed.readingGoals : [],
      gradeGoals: Array.isArray(parsed.gradeGoals) ? parsed.gradeGoals : [],
    };
  } catch {
    return createEmptyWorkspace();
  }
}

export function saveLocalWorkspace(data: LocalWorkspaceData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.error('Could not save local data:', err);
  }
}

export function exportWorkspaceBackup(data: LocalWorkspaceData): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `habitly-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseWorkspaceBackup(rawText: string): LocalWorkspaceData {
  const parsed = JSON.parse(rawText) as Partial<LocalWorkspaceData>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup file format.');
  }
  const defaults = createEmptyWorkspace();
  return {
    version: 1,
    settings: { ...defaults.settings, ...(parsed.settings || {}), ownerId: LOCAL_USER_ID },
    habits: Array.isArray(parsed.habits) ? parsed.habits : [],
    habitLogs: Array.isArray(parsed.habitLogs) ? parsed.habitLogs : [],
    routines: Array.isArray(parsed.routines) ? parsed.routines : [],
    workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],
    workoutLogs: Array.isArray(parsed.workoutLogs) ? parsed.workoutLogs : [],
    rewards: Array.isArray(parsed.rewards) ? parsed.rewards : [],
    redemptions: Array.isArray(parsed.redemptions) ? parsed.redemptions : [],
    reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
    appleEvents: Array.isArray(parsed.appleEvents) ? parsed.appleEvents : [],
    meals: Array.isArray(parsed.meals) ? parsed.meals : [],
    mealPlans: Array.isArray(parsed.mealPlans) ? parsed.mealPlans : [],
    prepTasks: Array.isArray(parsed.prepTasks) ? parsed.prepTasks : [],
    groceryItems: Array.isArray(parsed.groceryItems) ? parsed.groceryItems : [],
    events: Array.isArray(parsed.events) ? parsed.events : [],
    healthLogs: Array.isArray(parsed.healthLogs) ? parsed.healthLogs : [],
    studyBlocks: Array.isArray(parsed.studyBlocks) ? parsed.studyBlocks : [],
    studySessions: Array.isArray(parsed.studySessions) ? parsed.studySessions : [],
    readingGoals: Array.isArray(parsed.readingGoals) ? parsed.readingGoals : [],
    gradeGoals: Array.isArray(parsed.gradeGoals) ? parsed.gradeGoals : [],
  };
}
