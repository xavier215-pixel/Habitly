export type ThemeMode = 'light' | 'dark' | 'system';

export type HabitCategory = 'health' | 'focus' | 'mindfulness' | 'fitness' | 'learning' | 'personal';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'anytime';

export type WorkoutFocus = 'strength' | 'cardio' | 'mobility' | 'hiit' | 'recovery' | 'full_body';

export type RewardCategory = 'treat' | 'leisure' | 'gear' | 'milestone' | 'custom';

export type ReminderSourceType = 'habit' | 'routine' | 'workout' | 'custom';

export type NavTab = 'today' | 'assistant' | 'calendar' | 'study' | 'routines' | 'workouts' | 'meals' | 'health' | 'analytics' | 'rewards' | 'reminders';

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type EventCategory = 'school' | 'home';

export type MoodRating = 1 | 2 | 3 | 4 | 5;

export interface UserSettings {
  ownerId: string;
  displayName: string;
  email: string;
  theme: ThemeMode;
  pointsBalance: number;
  totalPointsEarned: number;
  notificationsEnabled: boolean;
  dailySummaryTime: string;
  selectedGoogleCalendarId: string;
  googleSyncEnabled: boolean;
  appleCalendarLabel: string;
  weekStartsOn: 0 | 1;
  profileAvatarDataUrl?: string;
}

export interface Habit {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  category: HabitCategory;
  frequencyDays: number[];
  reminderTime: string;
  reminderEnabled: boolean;
  durationMinutes: number;
  pointsReward: number;
  color: string;
  routineId: string;
  googleEventId: string;
  archived: boolean;
}

export interface HabitLog {
  id: string;
  ownerId: string;
  habitId: string;
  date: string;
  completed: boolean;
  pointsAwarded: number;
  completedAt: string;
}

export interface Routine {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  timeOfDay: TimeOfDay;
  startTime: string;
  reminderEnabled: boolean;
  daysOfWeek: number[];
  habitIds: string[];
  bonusPoints: number;
  googleEventId: string;
}

export interface ExerciseItem {
  name: string;
  sets: number;
  reps: string;
  restSeconds: number;
  notes: string;
}

export interface WorkoutRoutine {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  focus: WorkoutFocus;
  scheduledDays: number[];
  scheduledTime: string;
  durationMinutes: number;
  reminderEnabled: boolean;
  pointsReward: number;
  exercises: ExerciseItem[];
  googleEventId: string;
}

export interface WorkoutLog {
  id: string;
  ownerId: string;
  workoutId: string;
  workoutTitle: string;
  date: string;
  durationMinutes: number;
  completedExercises: number;
  totalExercises: number;
  pointsAwarded: number;
  notes: string;
}

export interface CustomReward {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  costPoints: number;
  category: RewardCategory;
  streakRequirement: number;
  repeatable: boolean;
  redeemedCount: number;
  lastRedeemedAt: string;
}

export interface RewardRedemption {
  id: string;
  ownerId: string;
  rewardId: string;
  rewardTitle: string;
  pointsSpent: number;
  redeemedAt: string;
}

export interface ReminderRule {
  id: string;
  ownerId: string;
  title: string;
  message: string;
  time: string;
  daysOfWeek: number[];
  sourceType: ReminderSourceType;
  sourceId: string;
  enabled: boolean;
}

export interface ImportedCalendarEvent {
  id: string;
  ownerId: string;
  externalUid: string;
  title: string;
  description: string;
  location: string;
  startIso: string;
  endIso: string;
  allDay: boolean;
  source: 'apple_ics';
}

export interface CalendarEventItem {
  id: string;
  ownerId: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm or ''
  endTime: string; // HH:mm or ''
  allDay: boolean;
  category: EventCategory;
  notes: string;
}

export const EVENT_CATEGORIES: { value: EventCategory; label: string; color: string }[] = [
  { value: 'school', label: 'School', color: '#DC2626' },
  { value: 'home', label: 'Home', color: '#2563EB' },
];

export interface DailyHealthLog {
  date: string; // YYYY-MM-DD
  ownerId: string;
  sleepHours: number;
  sleepQuality: MoodRating;
  bedTime: string;
  wakeTime: string;
  waterMl: number;
  waterGoalMl: number;
  steps: number;
  stepsGoal: number;
  activeMinutes: number;
  activeMinutesGoal: number;
  movementNotes: string;
  energy: MoodRating;
  mood: MoodRating;
  stress: MoodRating;
  checkInDone: boolean;
  checkInNotes: string;
  updatedAt: string;
}

export interface StudyBlock {
  id: string;
  ownerId: string;
  title: string;
  subject: string;
  startTime: string;
  durationMinutes: number;
  daysOfWeek: number[];
  completedDates: string[];
  pointsReward: number;
  notes: string;
}

export interface StudySessionLog {
  id: string;
  ownerId: string;
  date: string; // YYYY-MM-DD
  subject: string;
  durationMinutes: number;
  pointsAwarded: number;
  completedAt: string;
}

export interface ReadingGoal {
  id: string;
  ownerId: string;
  title: string;
  author: string;
  currentPage: number;
  targetPages: number;
  dueDate: string; // YYYY-MM-DD or ''
  notes: string;
}

export interface GradeGoal {
  id: string;
  ownerId: string;
  subject: string;
  currentGrade: number; // 0..100
  targetGrade: number; // 0..100
  examDate: string; // YYYY-MM-DD or ''
  notes: string;
}

export interface MealRecipe {
  id: string;
  ownerId: string;
  title: string;
  slot: MealSlot;
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  prepMinutes: number;
  servings: number;
  ingredients: string[];
  notes: string;
}

export interface MealPlanEntry {
  id: string;
  ownerId: string;
  date: string; // YYYY-MM-DD
  slot: MealSlot;
  mealId: string;
  title: string;
  calories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  prepMinutes: number;
  ingredients: string[];
  notes: string;
  prepped: boolean;
  pointsReward: number;
}

export interface PrepTask {
  id: string;
  ownerId: string;
  title: string;
  weekStart: string; // YYYY-MM-DD (Monday)
  scheduledDay: number; // 0..6
  scheduledTime: string; // HH:mm
  durationMinutes: number;
  notes: string;
  completed: boolean;
  pointsReward: number;
  googleEventId: string;
}

export interface GroceryItem {
  id: string;
  ownerId: string;
  weekStart: string; // YYYY-MM-DD
  name: string;
  checked: boolean;
  custom: boolean;
}

export const MEAL_SLOTS: { value: MealSlot; label: string }[] = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'snack', label: 'Snack' },
];

export interface GoogleCalendarListItem {
  id: string;
  summary: string;
  primary?: boolean;
  backgroundColor?: string;
  accessRole?: string;
}

export interface GoogleCalendarEvent {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start: { dateTime?: string; date?: string; timeZone?: string };
  end: { dateTime?: string; date?: string; timeZone?: string };
  recurrence?: string[];
  colorId?: string;
}

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const DAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

export const HABIT_CATEGORIES: { value: HabitCategory; label: string; color: string }[] = [
  { value: 'health', label: 'Health', color: '#1F5E45' },
  { value: 'fitness', label: 'Fitness', color: '#0F766E' },
  { value: 'focus', label: 'Focus', color: '#1D4ED8' },
  { value: 'mindfulness', label: 'Mindfulness', color: '#4F46E5' },
  { value: 'learning', label: 'Learning', color: '#B45309' },
  { value: 'personal', label: 'Personal', color: '#475569' },
];

export const WORKOUT_FOCUSES: { value: WorkoutFocus; label: string }[] = [
  { value: 'strength', label: 'Strength' },
  { value: 'full_body', label: 'Full Body' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'hiit', label: 'HIIT' },
  { value: 'mobility', label: 'Mobility' },
  { value: 'recovery', label: 'Recovery' },
];

export const REWARD_CATEGORIES: { value: RewardCategory; label: string }[] = [
  { value: 'treat', label: 'Treat' },
  { value: 'leisure', label: 'Leisure' },
  { value: 'gear', label: 'Gear' },
  { value: 'milestone', label: 'Milestone' },
  { value: 'custom', label: 'Custom' },
];

export const LIMITS = {
  titleMax: 100,
  descMax: 300,
  workoutDescMax: 400,
  notesMax: 500,
  messageMax: 240,
  maxExercises: 30,
  maxRoutineHabits: 30,
  displayNameMax: 80,
  emailMax: 120,
} as const;
