import React, { useEffect, useRef, useState } from 'react';
import { addDays, format, startOfWeek } from 'date-fns';
import {
  Calculator,
  CalendarPlus,
  CheckCircle2,
  Droplets,
  Layers,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import {
  DAY_LABELS,
  Habit,
  HabitCategory,
  MealPlanEntry,
  MealRecipe,
  MealSlot,
  NavTab,
  PrepTask,
  Routine,
  TimeOfDay,
} from '../types';
import { makeId } from '../lib/dataService';
import { dateKey } from '../lib/streaks';

type AssistantMode = 'chat' | 'meal_plan' | 'routine' | 'nutrition';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface GeneratedMealPlan {
  summary: string;
  dailyTargets: {
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
  };
  recipes: {
    title: string;
    slot: MealSlot;
    dayOffset: number;
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    prepMinutes: number;
    servings: number;
    ingredients: string[];
    notes: string;
  }[];
  prepTasks: {
    title: string;
    scheduledDay: number;
    scheduledTime: string;
    durationMinutes: number;
    notes: string;
  }[];
}

interface GeneratedRoutinePlan {
  summary: string;
  routineTitle: string;
  routineDescription: string;
  timeOfDay: TimeOfDay;
  startTime: string;
  daysOfWeek: number[];
  bonusPoints: number;
  habits: {
    title: string;
    description: string;
    category: HabitCategory;
    durationMinutes: number;
    reminderTime: string;
    pointsReward: number;
  }[];
}

interface GeneratedNutritionPlan {
  summary: string;
  bmrCalories: number;
  tdeeCalories: number;
  targetCalories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fiberGrams: number;
  waterMl: number;
  sleepHoursTarget: number;
  dailyTips: string[];
  sampleDayBreakdown: {
    meal: string;
    calories: number;
    proteinGrams: number;
    idea: string;
  }[];
  disclaimer: string;
}

interface AssistantViewProps {
  userId: string;
  workspaceContext: string;
  onImportMealPlan: (payload: {
    recipes: MealRecipe[];
    entries: MealPlanEntry[];
    prepTasks: PrepTask[];
  }) => Promise<void>;
  onImportRoutinePlan: (payload: { routine: Routine; habits: Habit[] }) => Promise<void>;
  onApplyWaterGoal: (waterMl: number) => Promise<void>;
  onNavigateTab: (tab: NavTab) => void;
}

const CHAT_STORAGE_KEY = 'habitly_ai_chat_v1';

const QUICK_PROMPTS = [
  'Analyze my health, study, and habit progress today',
  'Suggest a 5-day high-protein student meal prep plan',
  'How should I balance school deadlines with workouts?',
  'Give me a 15-minute evening wind-down routine',
];

const GLASS_CARD =
  'rounded-2xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)]';

const INPUT_CLS =
  'w-full min-h-[42px] px-3 rounded-xl bg-[#F4F6FB] dark:bg-[#090B14]/80 border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF] focus:outline-none focus:ring-2 focus:ring-[#9B6CFF]';

const CATEGORY_COLORS: Record<HabitCategory, string> = {
  health: '#1F5E45',
  fitness: '#0F766E',
  focus: '#1D4ED8',
  mindfulness: '#4F46E5',
  learning: '#B45309',
  personal: '#475569',
};

export const AssistantView: React.FC<AssistantViewProps> = ({
  userId,
  workspaceContext,
  onImportMealPlan,
  onImportRoutinePlan,
  onApplyWaterGoal,
  onNavigateTab,
}) => {
  const [mode, setMode] = useState<AssistantMode>('chat');
  const [error, setError] = useState<string | null>(null);

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(CHAT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage error
    }
    return [
      {
        id: 'welcome',
        role: 'assistant',
        text: 'Hi! I am your Habitly AI Coach. Ask me to build custom meal plans, calculate your daily calories and macros, design routines around school or work, or review your current health and study goals.',
      },
    ];
  });
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Meal plan form state
  const [mealGoal, setMealGoal] = useState('Balanced energy and lean muscle');
  const [dietStyle, setDietStyle] = useState('No restrictions');
  const [calorieTarget, setCalorieTarget] = useState('2200');
  const [proteinTarget, setProteinTarget] = useState('140');
  const [allergies, setAllergies] = useState('');
  const [mealLoading, setMealLoading] = useState(false);
  const [mealResult, setMealResult] = useState<GeneratedMealPlan | null>(null);
  const [mealImported, setMealImported] = useState(false);

  // Routine form state
  const [routineGoal, setRoutineGoal] = useState('Focused morning study & health reset');
  const [routineTimeOfDay, setRoutineTimeOfDay] = useState<TimeOfDay>('morning');
  const [routineStartTime, setRoutineStartTime] = useState('07:00');
  const [routineMinutes, setRoutineMinutes] = useState('45');
  const [routineDays, setRoutineDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [routineLoading, setRoutineLoading] = useState(false);
  const [routineResult, setRoutineResult] = useState<GeneratedRoutinePlan | null>(null);
  const [routineImported, setRoutineImported] = useState(false);

  // Nutrition calculator form state
  const [age, setAge] = useState('20');
  const [sex, setSex] = useState('male');
  const [heightCm, setHeightCm] = useState('175');
  const [weightKg, setWeightKg] = useState('72');
  const [activityLevel, setActivityLevel] = useState('moderate (3-5 workouts/week)');
  const [nutritionGoal, setNutritionGoal] = useState('maintain weight and improve fitness');
  const [nutritionLoading, setNutritionLoading] = useState(false);
  const [nutritionResult, setNutritionResult] = useState<GeneratedNutritionPlan | null>(null);
  const [waterApplied, setWaterApplied] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // Ignore quota errors
    }
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendChatMessage = async (textOverride?: string) => {
    const content = (textOverride ?? chatInput).trim();
    if (!content || chatLoading) return;
    setError(null);
    const userMsg: ChatMessage = { id: makeId('msg'), role: 'user', text: content };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setChatInput('');
    setChatLoading(true);
    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          context: workspaceContext,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Could not reach the AI assistant.');
      }
      setMessages((prev) => [
        ...prev,
        { id: makeId('msg'), role: 'assistant', text: String(json.reply || '') },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setChatLoading(false);
    }
  };

  const generatePlan = async <T,>(
    planMode: 'meal_plan' | 'routine' | 'nutrition',
    inputs: Record<string, unknown>,
    setLoading: (v: boolean) => void,
    onSuccess: (data: T) => void
  ) => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/assistant/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: planMode, inputs, context: workspaceContext }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Could not generate your plan.');
      }
      onSuccess(json.data as T);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const handleImportMeals = async () => {
    if (!mealResult) return;
    const monday = startOfWeek(new Date(), { weekStartsOn: 1 });
    const weekStartStr = dateKey(monday);
    const recipes: MealRecipe[] = [];
    const entries: MealPlanEntry[] = [];

    for (const item of mealResult.recipes) {
      const recipeId = makeId('recipe');
      const safeSlot: MealSlot = ['breakfast', 'lunch', 'dinner', 'snack'].includes(item.slot)
        ? item.slot
        : 'dinner';
      const ingredients = Array.isArray(item.ingredients)
        ? item.ingredients.filter((x) => typeof x === 'string' && x.trim())
        : [];
      recipes.push({
        id: recipeId,
        ownerId: userId,
        title: item.title,
        slot: safeSlot,
        calories: Math.max(0, Math.round(item.calories || 0)),
        proteinGrams: Math.max(0, Math.round(item.proteinGrams || 0)),
        carbsGrams: Math.max(0, Math.round(item.carbsGrams || 0)),
        fatGrams: Math.max(0, Math.round(item.fatGrams || 0)),
        prepMinutes: Math.max(5, Math.round(item.prepMinutes || 20)),
        servings: Math.max(1, Math.round(item.servings || 1)),
        ingredients,
        notes: item.notes || '',
      });
      const offset = Math.max(0, Math.min(6, Math.round(item.dayOffset || 0)));
      entries.push({
        id: makeId('meal'),
        ownerId: userId,
        date: dateKey(addDays(monday, offset)),
        slot: safeSlot,
        mealId: recipeId,
        title: item.title,
        calories: Math.max(0, Math.round(item.calories || 0)),
        proteinGrams: Math.max(0, Math.round(item.proteinGrams || 0)),
        carbsGrams: Math.max(0, Math.round(item.carbsGrams || 0)),
        fatGrams: Math.max(0, Math.round(item.fatGrams || 0)),
        prepMinutes: Math.max(5, Math.round(item.prepMinutes || 20)),
        ingredients,
        notes: item.notes || '',
        prepped: false,
        pointsReward: 15,
      });
    }

    const prepTasks: PrepTask[] = (mealResult.prepTasks || []).map((t) => ({
      id: makeId('prep'),
      ownerId: userId,
      title: t.title,
      weekStart: weekStartStr,
      scheduledDay: Math.max(0, Math.min(6, Math.round(t.scheduledDay || 0))),
      scheduledTime: /^\d{2}:\d{2}$/.test(t.scheduledTime || '') ? t.scheduledTime : '15:00',
      durationMinutes: Math.max(10, Math.round(t.durationMinutes || 30)),
      notes: t.notes || '',
      completed: false,
      pointsReward: 25,
      googleEventId: '',
    }));

    await onImportMealPlan({ recipes, entries, prepTasks });
    setMealImported(true);
  };

  const handleImportRoutine = async () => {
    if (!routineResult) return;
    const routineId = makeId('routine');
    const days =
      Array.isArray(routineResult.daysOfWeek) && routineResult.daysOfWeek.length > 0
        ? [...new Set(routineResult.daysOfWeek.map((d) => Math.max(0, Math.min(6, Math.round(d)))))]
        : [0, 1, 2, 3, 4, 5, 6];

    const createdHabits: Habit[] = routineResult.habits.map((h) => {
      const cat: HabitCategory = [
        'health',
        'focus',
        'mindfulness',
        'fitness',
        'learning',
        'personal',
      ].includes(h.category)
        ? h.category
        : 'health';
      return {
        id: makeId('habit'),
        ownerId: userId,
        title: h.title,
        description: h.description || '',
        category: cat,
        frequencyDays: days,
        reminderTime: /^\d{2}:\d{2}$/.test(h.reminderTime || '') ? h.reminderTime : '08:00',
        reminderEnabled: true,
        durationMinutes: Math.max(2, Math.round(h.durationMinutes || 10)),
        pointsReward: Math.max(5, Math.min(50, Math.round(h.pointsReward || 10))),
        color: CATEGORY_COLORS[cat],
        routineId,
        googleEventId: '',
        archived: false,
      };
    });

    const routine: Routine = {
      id: routineId,
      ownerId: userId,
      title: routineResult.routineTitle,
      description: routineResult.routineDescription || '',
      timeOfDay: ['morning', 'afternoon', 'evening', 'anytime'].includes(routineResult.timeOfDay)
        ? routineResult.timeOfDay
        : 'morning',
      startTime: /^\d{2}:\d{2}$/.test(routineResult.startTime || '')
        ? routineResult.startTime
        : '07:00',
      reminderEnabled: true,
      daysOfWeek: days,
      habitIds: createdHabits.map((h) => h.id),
      bonusPoints: Math.max(10, Math.min(100, Math.round(routineResult.bonusPoints || 30))),
      googleEventId: '',
    };

    await onImportRoutinePlan({ routine, habits: createdHabits });
    setRoutineImported(true);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-[#231946]/85 via-[#121727]/78 to-[#0E2438]/82 backdrop-blur-2xl border border-white/[0.14] shadow-[0_24px_60px_-16px_rgba(3,5,14,0.75),inset_0_1px_0_rgba(255,255,255,0.14)] p-6 text-[#F4F5FF]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-widest text-[#42D9FF] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Habitly AI Coach
            </p>
            <h2 className="font-display text-2xl font-bold">
              Custom meal plans, routines &amp; health calculators
            </h2>
            <p className="text-sm text-white/75 max-w-2xl">
              Generate tailored plans directly from your schedule and add them straight into your
              Meals, Routines, Habits, and Health dashboard with one tap.
            </p>
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-black/[0.05] dark:bg-[#1B2236]/75 backdrop-blur-md border border-white/50 dark:border-white/[0.08]">
        {[
          { id: 'chat' as const, label: 'AI Chat', icon: MessageSquare },
          { id: 'meal_plan' as const, label: 'Meal Plan AI', icon: UtensilsCrossed },
          { id: 'routine' as const, label: 'Routine AI', icon: Layers },
          { id: 'nutrition' as const, label: 'Nutrition Calc', icon: Calculator },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id);
                setError(null);
              }}
              className={`min-h-[40px] px-4 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-all whitespace-nowrap ${
                active
                  ? 'bg-[#9B6CFF] text-[#090B14] font-semibold shadow-[0_6px_18px_rgba(155,108,255,0.4)]'
                  : 'text-[#5A625D] dark:text-[#9EA7C7] hover:text-[#141916] dark:hover:text-[#F4F5FF]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Error banner */}
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#FEF2F2] dark:bg-[#2A1515]/85 backdrop-blur-md border border-[#FCA5A5] dark:border-[#F87171]/50 px-4 py-3 text-sm text-[#991B1B] dark:text-[#FCA5A5]"
        >
          {error}
        </div>
      )}

      {/* CHAT MODE */}
      {mode === 'chat' && (
        <div className={`${GLASS_CARD} p-5 flex flex-col gap-4`}>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">
              Aware of your current habits, health snapshot, meals, study goals &amp; events.
            </p>
            <button
              type="button"
              onClick={() =>
                setMessages([
                  {
                    id: 'welcome',
                    role: 'assistant',
                    text: 'Fresh start! What would you like to plan or calculate today?',
                  },
                ])
              }
              className="text-xs text-[#5A625D] dark:text-[#9EA7C7] hover:text-[#F87171] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear chat
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendChatMessage(q)}
                disabled={chatLoading}
                className="text-xs px-3 py-1.5 rounded-xl bg-[#9B6CFF]/10 dark:bg-[#9B6CFF]/15 border border-[#9B6CFF]/25 text-[#5B21B6] dark:text-[#C4A7FF] hover:bg-[#9B6CFF]/25 transition-colors text-left"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="min-h-[280px] max-h-[460px] overflow-y-auto space-y-3 pr-1">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[#9B6CFF] text-[#090B14] font-medium'
                      : 'bg-white/60 dark:bg-[#1B2236]/80 border border-black/[0.06] dark:border-white/[0.09] text-[#141916] dark:text-[#F4F5FF]'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {chatLoading && (
              <div className="flex justify-start">
                <div className="rounded-2xl px-4 py-3 bg-white/60 dark:bg-[#1B2236]/80 border border-white/[0.09] text-sm text-[#9EA7C7] inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#9B6CFF]" />
                  Thinking...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendChatMessage();
            }}
            className="flex gap-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask about meal plans, macros, study routines, workouts..."
              className={INPUT_CLS}
            />
            <button
              type="submit"
              disabled={chatLoading || !chatInput.trim()}
              className="min-h-[42px] px-4 rounded-xl bg-[#9B6CFF] text-[#090B14] text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>
      )}

      {/* MEAL PLAN AI */}
      {mode === 'meal_plan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setMealImported(false);
              void generatePlan<GeneratedMealPlan>(
                'meal_plan',
                {
                  goal: mealGoal,
                  dietStyle,
                  dailyCalories: Number(calorieTarget) || 2000,
                  dailyProteinGrams: Number(proteinTarget) || 120,
                  allergiesOrDislikes: allergies,
                },
                setMealLoading,
                setMealResult
              );
            }}
            className={`lg:col-span-5 ${GLASS_CARD} p-6 space-y-4 h-fit`}
          >
            <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
              Meal plan preferences
            </h3>
            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Goal
              </label>
              <input value={mealGoal} onChange={(e) => setMealGoal(e.target.value)} className={INPUT_CLS} />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Diet style
              </label>
              <select value={dietStyle} onChange={(e) => setDietStyle(e.target.value)} className={INPUT_CLS}>
                <option>No restrictions</option>
                <option>High protein</option>
                <option>Vegetarian</option>
                <option>Vegan</option>
                <option>Mediterranean</option>
                <option>Gluten-free</option>
                <option>Budget student meals</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Target kcal/day
                </label>
                <input
                  type="number"
                  min={1000}
                  max={6000}
                  value={calorieTarget}
                  onChange={(e) => setCalorieTarget(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Target protein (g)
                </label>
                <input
                  type="number"
                  min={30}
                  max={350}
                  value={proteinTarget}
                  onChange={(e) => setProteinTarget(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Allergies or dislikes (optional)
              </label>
              <input
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="e.g., peanuts, mushrooms, seafood"
                className={INPUT_CLS}
              />
            </div>
            <button
              type="submit"
              disabled={mealLoading}
              className="w-full min-h-[44px] rounded-xl bg-[#FFBD69] text-[#090B14] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {mealLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {mealLoading ? 'Building meal plan...' : 'Generate custom meal plan'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {!mealResult ? (
              <div className={`${GLASS_CARD} p-8 text-center text-sm text-[#5A625D] dark:text-[#9EA7C7]`}>
                Enter your goals and click generate to get custom meals, macro estimates, and batch
                prep tasks ready to save into your Meal Planner.
              </div>
            ) : (
              <div className={`${GLASS_CARD} p-6 space-y-5`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                      Your generated meal plan
                    </h3>
                    <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-0.5">
                      {mealResult.summary}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={mealImported}
                    onClick={handleImportMeals}
                    className="min-h-[40px] px-4 rounded-xl bg-[#46D6A0] text-[#090B14] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-70"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {mealImported ? 'Added to Meal Planner' : 'Add to Meal Planner'}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Calories', val: `${Math.round(mealResult.dailyTargets.calories)} kcal`, color: 'text-[#FFBD69]' },
                    { label: 'Protein', val: `${Math.round(mealResult.dailyTargets.proteinGrams)} g`, color: 'text-[#46D6A0]' },
                    { label: 'Carbs', val: `${Math.round(mealResult.dailyTargets.carbsGrams)} g`, color: 'text-[#42D9FF]' },
                    { label: 'Fat', val: `${Math.round(mealResult.dailyTargets.fatGrams)} g`, color: 'text-[#9B6CFF]' },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className="rounded-xl bg-black/[0.03] dark:bg-[#1B2236]/75 border border-black/[0.05] dark:border-white/[0.08] p-3"
                    >
                      <p className="text-[11px] text-[#5A625D] dark:text-[#9EA7C7]">{m.label}</p>
                      <p className={`font-mono text-sm font-bold tabular-nums mt-0.5 ${m.color}`}>
                        {m.val}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="space-y-2.5">
                  {mealResult.recipes.map((r, i) => (
                    <div
                      key={`${r.title}-${i}`}
                      className="rounded-xl bg-black/[0.03] dark:bg-[#1B2236]/65 border border-black/[0.05] dark:border-white/[0.08] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">
                          {r.title}
                        </p>
                        <span className="font-mono text-xs tabular-nums text-[#FFBD69]">
                          {format(addDays(startOfWeek(new Date(), { weekStartsOn: 1 }), r.dayOffset || 0), 'EEE')} · {r.slot} · {Math.round(r.calories)} kcal
                        </span>
                      </div>
                      <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-1 font-mono tabular-nums">
                        {Math.round(r.proteinGrams)}g P · {Math.round(r.carbsGrams)}g C · {Math.round(r.fatGrams)}g F · {r.prepMinutes}m prep
                      </p>
                      {r.ingredients?.length > 0 && (
                        <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-1.5">
                          {r.ingredients.join(', ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {mealImported && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('meals')}
                    className="text-xs font-medium text-[#46D6A0] hover:underline inline-flex items-center gap-1"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    Open Meal Planner
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ROUTINE AI */}
      {mode === 'routine' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setRoutineImported(false);
              void generatePlan<GeneratedRoutinePlan>(
                'routine',
                {
                  goal: routineGoal,
                  timeOfDay: routineTimeOfDay,
                  startTime: routineStartTime,
                  availableMinutes: Number(routineMinutes) || 45,
                  daysOfWeek: routineDays,
                },
                setRoutineLoading,
                setRoutineResult
              );
            }}
            className={`lg:col-span-5 ${GLASS_CARD} p-6 space-y-4 h-fit`}
          >
            <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
              Routine builder inputs
            </h3>
            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                What should this routine achieve?
              </label>
              <input
                value={routineGoal}
                onChange={(e) => setRoutineGoal(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Window
                </label>
                <select
                  value={routineTimeOfDay}
                  onChange={(e) => setRoutineTimeOfDay(e.target.value as TimeOfDay)}
                  className={INPUT_CLS}
                >
                  <option value="morning">Morning</option>
                  <option value="afternoon">Afternoon</option>
                  <option value="evening">Evening</option>
                  <option value="anytime">Anytime</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Start
                </label>
                <input
                  type="time"
                  value={routineStartTime}
                  onChange={(e) => setRoutineStartTime(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Minutes
                </label>
                <input
                  type="number"
                  min={10}
                  max={240}
                  value={routineMinutes}
                  onChange={(e) => setRoutineMinutes(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-2">
                Days
              </label>
              <div className="grid grid-cols-7 gap-1.5">
                {DAY_LABELS.map((label, idx) => {
                  const selected = routineDays.includes(idx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() =>
                        setRoutineDays((prev) =>
                          selected ? prev.filter((d) => d !== idx) : [...prev, idx].sort()
                        )
                      }
                      className={`min-h-[36px] rounded-lg text-xs font-medium border ${
                        selected
                          ? 'bg-[#9B6CFF] border-[#9B6CFF] text-[#090B14] font-semibold'
                          : 'border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="submit"
              disabled={routineLoading}
              className="w-full min-h-[44px] rounded-xl bg-[#9B6CFF] text-[#090B14] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {routineLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {routineLoading ? 'Designing routine...' : 'Generate custom routine'}
            </button>
          </form>

          <div className="lg:col-span-7">
            {!routineResult ? (
              <div className={`${GLASS_CARD} p-8 text-center text-sm text-[#5A625D] dark:text-[#9EA7C7]`}>
                Describe your ideal routine to generate sequenced habits with reminder times and
                save them directly to Routines &amp; Today.
              </div>
            ) : (
              <div className={`${GLASS_CARD} p-6 space-y-4`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                      {routineResult.routineTitle}
                    </h3>
                    <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-0.5">
                      {routineResult.summary}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={routineImported}
                    onClick={handleImportRoutine}
                    className="min-h-[40px] px-4 rounded-xl bg-[#46D6A0] text-[#090B14] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-70"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {routineImported ? 'Added to Routines' : 'Add to Routines & Habits'}
                  </button>
                </div>

                <div className="space-y-2.5">
                  {routineResult.habits.map((h, i) => (
                    <div
                      key={`${h.title}-${i}`}
                      className="rounded-xl bg-black/[0.03] dark:bg-[#1B2236]/65 border border-black/[0.05] dark:border-white/[0.08] p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">
                          {h.title}
                        </p>
                        <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-0.5">
                          {h.description}
                        </p>
                      </div>
                      <span className="font-mono text-xs tabular-nums text-[#9B6CFF] shrink-0">
                        {h.reminderTime} · {h.durationMinutes}m
                      </span>
                    </div>
                  ))}
                </div>

                {routineImported && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('routines')}
                    className="text-xs font-medium text-[#46D6A0] hover:underline"
                  >
                    Open Routines
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* NUTRITION CALCULATOR */}
      {mode === 'nutrition' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setWaterApplied(false);
              void generatePlan<GeneratedNutritionPlan>(
                'nutrition',
                {
                  age: Number(age) || 20,
                  sex,
                  heightCm: Number(heightCm) || 175,
                  weightKg: Number(weightKg) || 70,
                  activityLevel,
                  goal: nutritionGoal,
                },
                setNutritionLoading,
                setNutritionResult
              );
            }}
            className={`lg:col-span-5 ${GLASS_CARD} p-6 space-y-4 h-fit`}
          >
            <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
              Health &amp; nutrition stats
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Age
                </label>
                <input
                  type="number"
                  min={13}
                  max={100}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Sex
                </label>
                <select value={sex} onChange={(e) => setSex(e.target.value)} className={INPUT_CLS}>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="prefer not to say">Prefer not to say</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Height (cm)
                </label>
                <input
                  type="number"
                  min={100}
                  max={250}
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Weight (kg)
                </label>
                <input
                  type="number"
                  min={30}
                  max={250}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Activity level
              </label>
              <select
                value={activityLevel}
                onChange={(e) => setActivityLevel(e.target.value)}
                className={INPUT_CLS}
              >
                <option>sedentary (desk/study, minimal exercise)</option>
                <option>light (1-3 workouts/week)</option>
                <option>moderate (3-5 workouts/week)</option>
                <option>very active (6-7 workouts/week)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                Goal
              </label>
              <select
                value={nutritionGoal}
                onChange={(e) => setNutritionGoal(e.target.value)}
                className={INPUT_CLS}
              >
                <option>lose fat sustainably</option>
                <option>maintain weight and improve fitness</option>
                <option>build lean muscle</option>
                <option>boost energy and focus for school</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={nutritionLoading}
              className="w-full min-h-[44px] rounded-xl bg-[#42D9FF] text-[#090B14] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {nutritionLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Calculator className="w-4 h-4" />
              )}
              {nutritionLoading ? 'Calculating...' : 'Calculate my targets'}
            </button>
          </form>

          <div className="lg:col-span-7">
            {!nutritionResult ? (
              <div className={`${GLASS_CARD} p-8 text-center text-sm text-[#5A625D] dark:text-[#9EA7C7]`}>
                Enter your details to compute estimated BMR, TDEE, daily calories, macros, fiber,
                hydration, and sleep targets.
              </div>
            ) : (
              <div className={`${GLASS_CARD} p-6 space-y-5`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                      Your daily health targets
                    </h3>
                    <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-0.5">
                      {nutritionResult.summary}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={waterApplied}
                    onClick={async () => {
                      await onApplyWaterGoal(Math.round(nutritionResult.waterMl || 2500));
                      setWaterApplied(true);
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-[#42D9FF] text-[#090B14] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-70"
                  >
                    <Droplets className="w-4 h-4" />
                    {waterApplied
                      ? 'Water goal saved'
                      : `Set ${(nutritionResult.waterMl / 1000).toFixed(1)}L water goal`}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'BMR', val: `${Math.round(nutritionResult.bmrCalories)} kcal`, color: 'text-[#9EA7C7]' },
                    { label: 'TDEE', val: `${Math.round(nutritionResult.tdeeCalories)} kcal`, color: 'text-[#9B6CFF]' },
                    { label: 'Target kcal', val: `${Math.round(nutritionResult.targetCalories)} kcal`, color: 'text-[#FFBD69]' },
                    { label: 'Sleep goal', val: `${nutritionResult.sleepHoursTarget} hrs`, color: 'text-[#42D9FF]' },
                    { label: 'Protein', val: `${Math.round(nutritionResult.proteinGrams)} g`, color: 'text-[#46D6A0]' },
                    { label: 'Carbs', val: `${Math.round(nutritionResult.carbsGrams)} g`, color: 'text-[#42D9FF]' },
                    { label: 'Fat', val: `${Math.round(nutritionResult.fatGrams)} g`, color: 'text-[#9B6CFF]' },
                    { label: 'Fiber', val: `${Math.round(nutritionResult.fiberGrams)} g`, color: 'text-[#FFBD69]' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl bg-black/[0.03] dark:bg-[#1B2236]/70 border border-black/[0.05] dark:border-white/[0.08] p-3"
                    >
                      <p className="text-[11px] text-[#5A625D] dark:text-[#9EA7C7]">{item.label}</p>
                      <p className={`font-mono text-sm font-bold tabular-nums mt-0.5 ${item.color}`}>
                        {item.val}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#5A625D] dark:text-[#9EA7C7]">
                    Sample day split
                  </p>
                  {nutritionResult.sampleDayBreakdown.map((s, idx) => (
                    <div
                      key={`${s.meal}-${idx}`}
                      className="rounded-xl bg-black/[0.03] dark:bg-[#1B2236]/60 border border-black/[0.05] dark:border-white/[0.07] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#141916] dark:text-[#F4F5FF]">
                          {s.meal}
                        </p>
                        <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">{s.idea}</p>
                      </div>
                      <span className="font-mono text-xs tabular-nums text-[#46D6A0]">
                        {Math.round(s.calories)} kcal · {Math.round(s.proteinGrams)}g P
                      </span>
                    </div>
                  ))}
                </div>

                {nutritionResult.dailyTips?.length > 0 && (
                  <ul className="space-y-1.5 text-xs text-[#5A625D] dark:text-[#9EA7C7] list-disc pl-5">
                    {nutritionResult.dailyTips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                )}

                <p className="text-[11px] text-[#6B746E] dark:text-[#6D7799] pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                  {nutritionResult.disclaimer ||
                    'Estimates are for general informational purposes only and are not medical advice.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
