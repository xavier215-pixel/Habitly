import React, { useMemo, useState } from 'react';
import { addDays, addWeeks, format, isSameDay, startOfWeek, subWeeks } from 'date-fns';
import {
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Plus,
  ShoppingBasket,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  DAY_LABELS,
  GroceryItem,
  LIMITS,
  MEAL_SLOTS,
  MealPlanEntry,
  MealRecipe,
  MealSlot,
  PrepTask,
} from '../types';
import { makeId } from '../lib/dataService';
import { dateKey } from '../lib/streaks';
import { ConfirmDialog } from './ConfirmDialog';

type MealsSubTab = 'plan' | 'prep' | 'grocery' | 'recipes';

interface MealsViewProps {
  userId: string;
  meals: MealRecipe[];
  mealPlans: MealPlanEntry[];
  prepTasks: PrepTask[];
  groceryItems: GroceryItem[];
  onSaveMealRecipe: (recipe: MealRecipe) => Promise<void>;
  onDeleteMealRecipe: (mealId: string) => Promise<void>;
  onSaveMealPlanEntry: (entry: MealPlanEntry) => Promise<void>;
  onDeleteMealPlanEntry: (entryId: string) => Promise<void>;
  onToggleMealPrepped: (entry: MealPlanEntry, prepped: boolean) => Promise<void>;
  onSavePrepTask: (task: PrepTask) => Promise<void>;
  onDeletePrepTask: (taskId: string) => Promise<void>;
  onTogglePrepTask: (task: PrepTask, completed: boolean) => Promise<void>;
  onSaveGroceryItem: (item: GroceryItem) => Promise<void>;
  onReplaceGroceryItems: (items: GroceryItem[]) => Promise<void>;
  onDeleteGroceryItem: (itemId: string) => Promise<void>;
  onLoadStarterMealWeek: (weekStartDate: Date) => Promise<void>;
  onSyncPrepToGoogle: (task: PrepTask) => void;
  onExportAppleIcs: () => void;
  onNotify: (title: string, body: string) => void;
}

const MEAL_COVER = '/src/assets/images/meal_prep_cover_1798524230586.jpg';

const SUB_TABS: { id: MealsSubTab; label: string }[] = [
  { id: 'plan', label: 'Weekly plan' },
  { id: 'prep', label: 'Prep checklist' },
  { id: 'grocery', label: 'Grocery list' },
  { id: 'recipes', label: 'Saved recipes' },
];

function slotLabel(slot: MealSlot): string {
  return MEAL_SLOTS.find((s) => s.value === slot)?.label || slot;
}

function parseIngredientsText(text: string): string[] {
  return text
    .split(/\n|,/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 40);
}

export const MealsView: React.FC<MealsViewProps> = ({
  userId,
  meals,
  mealPlans,
  prepTasks,
  groceryItems,
  onSaveMealRecipe,
  onDeleteMealRecipe,
  onSaveMealPlanEntry,
  onDeleteMealPlanEntry,
  onToggleMealPrepped,
  onSavePrepTask,
  onDeletePrepTask,
  onTogglePrepTask,
  onSaveGroceryItem,
  onReplaceGroceryItems,
  onDeleteGroceryItem,
  onLoadStarterMealWeek,
  onSyncPrepToGoogle,
  onExportAppleIcs,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<MealsSubTab>('plan');
  const [weekStart, setWeekStart] = useState<Date>(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 })
  );
  const [coverFailed, setCoverFailed] = useState(false);

  // Plan modal state
  const [editingPlan, setEditingPlan] = useState<MealPlanEntry | null>(null);
  const [isNewPlan, setIsNewPlan] = useState(false);
  const [planIngredientsText, setPlanIngredientsText] = useState('');
  const [saveAlsoAsRecipe, setSaveAlsoAsRecipe] = useState(false);

  // Recipe modal state
  const [editingRecipe, setEditingRecipe] = useState<MealRecipe | null>(null);
  const [isNewRecipe, setIsNewRecipe] = useState(false);
  const [recipeIngredientsText, setRecipeIngredientsText] = useState('');

  // Quick assign recipe modal
  const [assigningRecipe, setAssigningRecipe] = useState<MealRecipe | null>(null);
  const [assignDate, setAssignDate] = useState<string>(() => dateKey(new Date()));
  const [assignSlot, setAssignSlot] = useState<MealSlot>('lunch');

  // Prep task modal state
  const [editingPrep, setEditingPrep] = useState<PrepTask | null>(null);
  const [isNewPrep, setIsNewPrep] = useState(false);

  // Grocery input
  const [newGroceryName, setNewGroceryName] = useState('');

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'plan' | 'prep' | 'recipe';
    id: string;
    title: string;
  } | null>(null);

  const weekStartKey = dateKey(weekStart);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );
  const weekDayKeys = useMemo(() => new Set(weekDays.map((d) => dateKey(d))), [weekDays]);

  const weekPlans = useMemo(
    () => mealPlans.filter((p) => weekDayKeys.has(p.date)),
    [mealPlans, weekDayKeys]
  );

  const weekPrepTasks = useMemo(
    () =>
      prepTasks
        .filter((t) => t.weekStart === weekStartKey)
        .sort((a, b) => a.scheduledDay - b.scheduledDay || a.scheduledTime.localeCompare(b.scheduledTime)),
    [prepTasks, weekStartKey]
  );

  const weekGroceries = useMemo(
    () => groceryItems.filter((g) => g.weekStart === weekStartKey),
    [groceryItems, weekStartKey]
  );

  // Summary metrics
  const totalPlanned = weekPlans.length;
  const totalPrepped = weekPlans.filter((p) => p.prepped).length;
  const daysWithMeals = new Set(weekPlans.map((p) => p.date)).size;
  const totalCalories = weekPlans.reduce((acc, p) => acc + p.calories, 0);
  const totalProtein = weekPlans.reduce((acc, p) => acc + p.proteinGrams, 0);
  const avgDailyCalories = daysWithMeals > 0 ? Math.round(totalCalories / daysWithMeals) : 0;
  const avgDailyProtein = daysWithMeals > 0 ? Math.round(totalProtein / daysWithMeals) : 0;
  const groceryRemaining = weekGroceries.filter((g) => !g.checked).length;

  const isCurrentWeek = isSameDay(weekStart, startOfWeek(new Date(), { weekStartsOn: 1 }));
  const weekRangeLabel = `${format(weekStart, 'MMM d')} – ${format(addDays(weekStart, 6), 'MMM d')}`;

  // Open modals
  const openNewPlan = (dateStr?: string, slot: MealSlot = 'lunch') => {
    setIsNewPlan(true);
    setSaveAlsoAsRecipe(false);
    setPlanIngredientsText('');
    setEditingPlan({
      id: makeId('mplan'),
      ownerId: userId,
      date: dateStr || dateKey(new Date()),
      slot,
      mealId: '',
      title: '',
      calories: 500,
      proteinGrams: 30,
      carbsGrams: 45,
      fatGrams: 16,
      prepMinutes: 20,
      ingredients: [],
      notes: '',
      prepped: false,
      pointsReward: 15,
    });
  };

  const openEditPlan = (entry: MealPlanEntry) => {
    setIsNewPlan(false);
    setSaveAlsoAsRecipe(false);
    setPlanIngredientsText(entry.ingredients.join('\n'));
    setEditingPlan({ ...entry, ingredients: [...entry.ingredients] });
  };

  const applySavedRecipeToPlan = (recipeId: string) => {
    if (!editingPlan) return;
    if (!recipeId) {
      setEditingPlan({ ...editingPlan, mealId: '' });
      return;
    }
    const found = meals.find((m) => m.id === recipeId);
    if (!found) return;
    setEditingPlan({
      ...editingPlan,
      mealId: found.id,
      title: found.title,
      slot: found.slot,
      calories: found.calories,
      proteinGrams: found.proteinGrams,
      carbsGrams: found.carbsGrams,
      fatGrams: found.fatGrams,
      prepMinutes: found.prepMinutes,
      ingredients: [...found.ingredients],
      notes: found.notes,
    });
    setPlanIngredientsText(found.ingredients.join('\n'));
  };

  const handleSubmitPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan || !editingPlan.title.trim()) return;
    setSaving(true);
    try {
      const parsedIngredients = parseIngredientsText(planIngredientsText);
      const entryToSave: MealPlanEntry = {
        ...editingPlan,
        ingredients: parsedIngredients,
      };
      await onSaveMealPlanEntry(entryToSave);
      if (saveAlsoAsRecipe && isNewPlan) {
        await onSaveMealRecipe({
          id: makeId('meal'),
          ownerId: userId,
          title: entryToSave.title,
          slot: entryToSave.slot,
          calories: entryToSave.calories,
          proteinGrams: entryToSave.proteinGrams,
          carbsGrams: entryToSave.carbsGrams,
          fatGrams: entryToSave.fatGrams,
          prepMinutes: entryToSave.prepMinutes,
          servings: 1,
          ingredients: parsedIngredients,
          notes: entryToSave.notes,
        });
      }
      setEditingPlan(null);
    } finally {
      setSaving(false);
    }
  };

  const openNewRecipe = () => {
    setIsNewRecipe(true);
    setRecipeIngredientsText('');
    setEditingRecipe({
      id: makeId('meal'),
      ownerId: userId,
      title: '',
      slot: 'lunch',
      calories: 520,
      proteinGrams: 35,
      carbsGrams: 48,
      fatGrams: 16,
      prepMinutes: 25,
      servings: 2,
      ingredients: [],
      notes: '',
    });
  };

  const openEditRecipe = (recipe: MealRecipe) => {
    setIsNewRecipe(false);
    setRecipeIngredientsText(recipe.ingredients.join('\n'));
    setEditingRecipe({ ...recipe, ingredients: [...recipe.ingredients] });
  };

  const handleSubmitRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecipe || !editingRecipe.title.trim()) return;
    setSaving(true);
    try {
      await onSaveMealRecipe({
        ...editingRecipe,
        ingredients: parseIngredientsText(recipeIngredientsText),
      });
      setEditingRecipe(null);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmAssignRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningRecipe) return;
    setSaving(true);
    try {
      await onSaveMealPlanEntry({
        id: makeId('mplan'),
        ownerId: userId,
        date: assignDate,
        slot: assignSlot,
        mealId: assigningRecipe.id,
        title: assigningRecipe.title,
        calories: assigningRecipe.calories,
        proteinGrams: assigningRecipe.proteinGrams,
        carbsGrams: assigningRecipe.carbsGrams,
        fatGrams: assigningRecipe.fatGrams,
        prepMinutes: assigningRecipe.prepMinutes,
        ingredients: [...assigningRecipe.ingredients],
        notes: assigningRecipe.notes,
        prepped: false,
        pointsReward: 15,
      });
      setAssigningRecipe(null);
      setSubTab('plan');
    } finally {
      setSaving(false);
    }
  };

  const openNewPrep = () => {
    setIsNewPrep(true);
    setEditingPrep({
      id: makeId('prep'),
      ownerId: userId,
      title: '',
      weekStart: weekStartKey,
      scheduledDay: 0, // Sunday
      scheduledTime: '15:00',
      durationMinutes: 60,
      notes: '',
      completed: false,
      pointsReward: 30,
      googleEventId: '',
    });
  };

  const openEditPrep = (task: PrepTask) => {
    setIsNewPrep(false);
    setEditingPrep({ ...task });
  };

  const handleSubmitPrep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPrep || !editingPrep.title.trim()) return;
    setSaving(true);
    try {
      await onSavePrepTask(editingPrep);
      setEditingPrep(null);
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePrepTasks = async () => {
    const unprepped = weekPlans.filter((p) => !p.prepped);
    if (unprepped.length === 0) {
      onNotify('Nothing to prep', 'All meals in this week are already marked prepped.');
      return;
    }

    const existingTitles = new Set(weekPrepTasks.map((t) => t.title.toLowerCase()));
    const bySlot = new Map<MealSlot, MealPlanEntry[]>();
    for (const p of unprepped) {
      const list = bySlot.get(p.slot) || [];
      list.push(p);
      bySlot.set(p.slot, list);
    }

    let created = 0;
    for (const [slot, items] of bySlot.entries()) {
      const uniqueNames = [...new Set(items.map((i) => i.title))];
      const title = `Batch prep ${slotLabel(slot).toLowerCase()} (${items.length})`;
      if (existingTitles.has(title.toLowerCase())) continue;
      const totalMins = Math.min(180, Math.max(20, items.reduce((acc, i) => acc + Math.round(i.prepMinutes * 0.6), 0)));
      await onSavePrepTask({
        id: makeId('prep'),
        ownerId: userId,
        title,
        weekStart: weekStartKey,
        scheduledDay: 0,
        scheduledTime: slot === 'breakfast' ? '14:00' : slot === 'lunch' ? '15:00' : '16:00',
        durationMinutes: totalMins,
        notes: uniqueNames.slice(0, 4).join(', '),
        completed: false,
        pointsReward: 25,
        googleEventId: '',
      });
      created += 1;
    }

    if (created > 0) {
      onNotify('Prep checklist updated', `Added ${created} batch prep task(s) for this week.`);
    } else {
      onNotify('Already up to date', 'Batch prep tasks for this week already exist.');
    }
  };

  const handleGenerateGroceries = async () => {
    if (weekPlans.length === 0) {
      onNotify('No meals planned', 'Add meals to this week before generating a grocery list.');
      return;
    }

    const otherWeeks = groceryItems.filter((g) => g.weekStart !== weekStartKey);
    const customCurrent = weekGroceries.filter((g) => g.custom);
    const checkedByLower = new Map<string, boolean>();
    for (const g of weekGroceries) {
      checkedByLower.set(g.name.trim().toLowerCase(), g.checked);
    }

    const seen = new Set(customCurrent.map((c) => c.name.trim().toLowerCase()));
    const generated: GroceryItem[] = [];

    for (const entry of weekPlans) {
      for (const raw of entry.ingredients) {
        const clean = raw.trim();
        if (!clean) continue;
        const lower = clean.toLowerCase();
        if (seen.has(lower)) continue;
        seen.add(lower);
        generated.push({
          id: makeId('groc'),
          ownerId: userId,
          weekStart: weekStartKey,
          name: clean,
          checked: checkedByLower.get(lower) ?? false,
          custom: false,
        });
      }
    }

    await onReplaceGroceryItems([...otherWeeks, ...customCurrent, ...generated]);
    onNotify('Grocery list ready', `Synced ${generated.length + customCurrent.length} item(s) for this week.`);
  };

  const handleAddCustomGrocery = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGroceryName.trim();
    if (!trimmed) return;
    await onSaveGroceryItem({
      id: makeId('groc'),
      ownerId: userId,
      weekStart: weekStartKey,
      name: trimmed,
      checked: false,
      custom: true,
    });
    setNewGroceryName('');
  };

  const handleClearCheckedGroceries = async () => {
    const remaining = groceryItems.filter(
      (g) => g.weekStart !== weekStartKey || !g.checked
    );
    await onReplaceGroceryItems(remaining);
  };

  const handleCopyGroceries = async () => {
    if (weekGroceries.length === 0) return;
    const text = weekGroceries
      .map((g) => `${g.checked ? '[x]' : '[ ]'} ${g.name}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Copied to clipboard', `Copied ${weekGroceries.length} grocery item(s).`);
    } catch {
      onNotify('Copy unavailable', 'Select and copy the items manually in this browser.');
    }
  };

  return (
    <div className="space-y-8">
      {/* Editorial Cover Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-[#E4E7E4] dark:border-[#242D47] h-48 sm:h-56 bg-[#E8ECE9] dark:bg-[#121727]">
        {!coverFailed ? (
          <img
            src={MEAL_COVER}
            alt="Minimalist weekly meal prep containers with salmon, quinoa, and roasted vegetables"
            referrerPolicy="no-referrer"
            onError={() => setCoverFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#ECF3F0] to-[#DCE4DF] dark:from-[#18142B] dark:to-[#121727]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent flex flex-col justify-end p-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Meal planner &amp; prep</h2>
              <p className="mt-1 text-sm text-white/85 max-w-lg">
                Plan your week, batch prep meals ahead of time, build your grocery list, and earn
                reward points as you stay on track.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onExportAppleIcs}
                className="min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg bg-white/15 backdrop-blur-md text-white border border-white/25 hover:bg-white/25 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export .ics
              </button>
              <button
                type="button"
                onClick={() => openNewPlan(dateKey(weekStart), 'lunch')}
                className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg bg-white text-[#141916] hover:bg-white/90 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add meal
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4-Stat Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4">
          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Meals planned</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
            {totalPlanned}
          </p>
        </div>

        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4">
          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Prepped</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1F5E45] dark:text-[#9B6CFF]">
            {totalPrepped}/{totalPlanned}
          </p>
        </div>

        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4">
          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Avg daily intake</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
            {avgDailyCalories.toLocaleString()}
            <span className="ml-1 text-xs font-sans font-normal text-[#5A625D] dark:text-[#9EA7C7]">
              kcal
            </span>
          </p>
          <p className="mt-0.5 text-[11px] font-mono tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
            {avgDailyProtein}g protein / day
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSubTab('grocery')}
          className="text-left rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4 hover:border-[#1F5E45]/50 dark:hover:border-[#9B6CFF]/50 transition-colors"
        >
          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Grocery items left</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
            {groceryRemaining}
          </p>
        </button>
      </div>

      {/* Sub-tabs + Week switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E4E7E4] dark:border-[#242D47]">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-black/[0.05] dark:bg-[#1B2236]/75 backdrop-blur-md overflow-x-auto max-w-full">
          {SUB_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[36px] px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                subTab === tab.id
                  ? 'bg-white dark:bg-[#252E47] text-[#141916] dark:text-[#F4F5FF] shadow-xs'
                  : 'text-[#5A625D] dark:text-[#9EA7C7] hover:text-[#141916] dark:hover:text-[#F4F5FF]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {subTab !== 'recipes' && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setWeekStart((w) => subWeeks(w, 1))}
              aria-label="Previous week"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#E4E7E4] dark:border-[#242D47] text-[#5A625D] dark:text-[#9EA7C7] hover:bg-white dark:hover:bg-[#121727]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="min-w-[132px] text-center text-xs font-mono font-medium tabular-nums text-[#141916] dark:text-[#F4F5FF] whitespace-nowrap">
              {weekRangeLabel}
            </span>
            <button
              type="button"
              onClick={() => setWeekStart((w) => addWeeks(w, 1))}
              aria-label="Next week"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#E4E7E4] dark:border-[#242D47] text-[#5A625D] dark:text-[#9EA7C7] hover:bg-white dark:hover:bg-[#121727]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {!isCurrentWeek && (
              <button
                type="button"
                onClick={() => setWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))}
                className="min-h-[40px] px-3 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF] hover:bg-white dark:hover:bg-[#121727] whitespace-nowrap"
              >
                This week
              </button>
            )}
          </div>
        )}
      </div>

      {/* WEEKLY PLAN TAB */}
      {subTab === 'plan' && (
        <div className="space-y-6">
          {weekPlans.length === 0 && (
            <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-8 text-center">
              <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                Plan your meals for {weekRangeLabel}
              </h3>
              <p className="mt-2 text-sm text-[#5A625D] dark:text-[#9EA7C7] max-w-md mx-auto">
                Add meals to any day below, or load a balanced starter week with recipes, prep
                tasks, and a ready-to-shop grocery list.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => openNewPlan(dateKey(weekStart), 'breakfast')}
                  className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] hover:opacity-90 whitespace-nowrap"
                >
                  Create meal
                </button>
                <button
                  type="button"
                  onClick={() => onLoadStarterMealWeek(weekStart)}
                  className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF] hover:bg-[#F2F4F2] dark:hover:bg-[#1B2236] inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4 text-[#1F5E45] dark:text-[#9B6CFF]" />
                  Load balanced starter week
                </button>
              </div>
            </div>
          )}

          <div className="space-y-4">
            {weekDays.map((day) => {
              const dKey = dateKey(day);
              const isToday = isSameDay(day, new Date());
              const dayPlans = weekPlans.filter((p) => p.date === dKey);
              const dayCals = dayPlans.reduce((sum, p) => sum + p.calories, 0);
              const dayProtein = dayPlans.reduce((sum, p) => sum + p.proteinGrams, 0);

              return (
                <section
                  key={dKey}
                  className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-4 pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
                    <div className="flex items-baseline gap-2.5 min-w-0">
                      <h3 className="font-display text-sm sm:text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                        {format(day, 'EEEE')}
                      </h3>
                      <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
                        {format(day, 'MMM d')}
                      </span>
                      {isToday && (
                        <span className="text-xs font-medium text-[#1F5E45] dark:text-[#9B6CFF]">
                          · Today
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA7C7] shrink-0">
                      {dayCals > 0 ? `${dayCals.toLocaleString()} kcal · ${dayProtein}g protein` : 'No meals yet'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                    {MEAL_SLOTS.map(({ value: slot, label }) => {
                      const slotEntries = dayPlans.filter((p) => p.slot === slot);
                      return (
                        <div
                          key={slot}
                          className="rounded-lg bg-[#F7F8F7] dark:bg-[#0C0F1C] border border-[#E4E7E4] dark:border-[#1B2236] p-3 flex flex-col gap-2 min-h-[112px]"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium uppercase tracking-wide text-[#5A625D] dark:text-[#9EA7C7]">
                              {label}
                            </span>
                            <button
                              type="button"
                              onClick={() => openNewPlan(dKey, slot)}
                              aria-label={`Add ${label} on ${format(day, 'EEEE')}`}
                              className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-md text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#E4E7E4] dark:hover:bg-[#1B2236] hover:text-[#141916] dark:hover:text-[#F4F5FF]"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {slotEntries.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => openNewPlan(dKey, slot)}
                              className="flex-1 flex items-center justify-center text-xs text-[#6B746E] dark:text-[#6D7799] hover:text-[#1F5E45] dark:hover:text-[#9B6CFF] transition-colors rounded-md"
                            >
                              + Add {label.toLowerCase()}
                            </button>
                          ) : (
                            <div className="space-y-2">
                              {slotEntries.map((entry) => (
                                <div
                                  key={entry.id}
                                  className="rounded-md bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-2.5 space-y-2"
                                >
                                  <button
                                    type="button"
                                    onClick={() => openEditPlan(entry)}
                                    className="w-full text-left"
                                  >
                                    <p
                                      className={`text-xs font-semibold leading-snug ${
                                        entry.prepped
                                          ? 'text-[#1F5E45] dark:text-[#9B6CFF]'
                                          : 'text-[#141916] dark:text-[#F4F5FF]'
                                      }`}
                                    >
                                      {entry.title}
                                    </p>
                                    <p className="mt-1 font-mono text-[11px] tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
                                      {entry.calories} kcal · {entry.proteinGrams}g P
                                    </p>
                                  </button>

                                  <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-black/[0.06] dark:border-white/[0.08]">
                                    <button
                                      type="button"
                                      onClick={() => onToggleMealPrepped(entry, !entry.prepped)}
                                      className={`min-h-[30px] px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                                        entry.prepped
                                          ? 'bg-[#ECF3F0] dark:bg-[#1E1736] text-[#1F5E45] dark:text-[#9B6CFF]'
                                          : 'text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]'
                                      }`}
                                    >
                                      <Check className="w-3 h-3" strokeWidth={2.5} />
                                      {entry.prepped ? 'Prepped' : 'Mark prepped'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmDelete({
                                          kind: 'plan',
                                          id: entry.id,
                                          title: entry.title,
                                        })
                                      }
                                      aria-label={`Remove ${entry.title}`}
                                      className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-md text-[#5A625D] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5]"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* PREP CHECKLIST TAB */}
      {subTab === 'prep' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                Batch prep checklist
              </h3>
              <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-0.5">
                Schedule prep sessions for {weekRangeLabel} and export them to Apple or Google Calendar.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleGeneratePrepTasks}
                className="min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF] hover:bg-white dark:hover:bg-[#121727] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#1F5E45] dark:text-[#9B6CFF]" />
                Auto-generate from unprepped
              </button>
              <button
                type="button"
                onClick={openNewPrep}
                className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] hover:opacity-90 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add prep task
              </button>
            </div>
          </div>

          {weekPrepTasks.length === 0 ? (
            <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-10 text-center">
              <h4 className="font-display text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">
                No prep sessions scheduled for this week
              </h4>
              <p className="mt-2 text-xs text-[#5A625D] dark:text-[#9EA7C7] max-w-md mx-auto">
                Create a batch-cooking block or auto-generate tasks from the unprepped meals in your
                weekly plan.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={openNewPrep}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14]"
                >
                  Add prep task
                </button>
                <button
                  type="button"
                  onClick={handleGeneratePrepTasks}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF]"
                >
                  Auto-generate from unprepped
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              {weekPrepTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center gap-4 px-4 sm:px-5 py-4 hover:bg-[#FAFBF9] dark:hover:bg-[#1B2236] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onTogglePrepTask(task, !task.completed)}
                    aria-label={task.completed ? `Mark ${task.title} incomplete` : `Complete ${task.title}`}
                    aria-pressed={task.completed}
                    className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center shrink-0 border-2 transition-colors ${
                      task.completed
                        ? 'bg-[#1F5E45] dark:bg-[#9B6CFF] border-[#1F5E45] dark:border-[#9B6CFF] text-white dark:text-[#090B14]'
                        : 'border-[#C5CCC7] dark:border-[#3B4970] hover:border-[#1F5E45] dark:hover:border-[#9B6CFF]'
                    }`}
                  >
                    {task.completed && <Check className="w-5 h-5" strokeWidth={2.5} />}
                  </button>

                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-sm font-medium truncate ${
                        task.completed
                          ? 'line-through text-[#7B847E] dark:text-[#6D7799]'
                          : 'text-[#141916] dark:text-[#F4F5FF]'
                      }`}
                    >
                      {task.title}
                    </p>
                    <div className="mt-1 flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                      <span>{DAY_LABELS[task.scheduledDay]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{task.scheduledTime}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{task.durationMinutes} min</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">+{task.pointsReward} pts</span>
                      {task.googleEventId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#1F5E45] dark:text-[#9B6CFF]">Synced to Google</span>
                        </>
                      )}
                    </div>
                    {task.notes && (
                      <p className="mt-1 text-xs text-[#6B746E] dark:text-[#6D7799] truncate">
                        {task.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSyncPrepToGoogle(task)}
                      title="Sync to Google Calendar"
                      aria-label={`Sync ${task.title} to Google Calendar`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]"
                    >
                      <CalendarPlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditPrep(task)}
                      aria-label={`Edit ${task.title}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({ kind: 'prep', id: task.id, title: task.title })
                      }
                      aria-label={`Delete ${task.title}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1515] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* GROCERY LIST TAB */}
      {subTab === 'grocery' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                Grocery list
              </h3>
              <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-0.5">
                Deduplicated ingredients from your planned meals for {weekRangeLabel}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleGenerateGroceries}
                className="min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] hover:opacity-90 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ShoppingBasket className="w-3.5 h-3.5" />
                Generate from week&apos;s meals
              </button>
              <button
                type="button"
                onClick={handleCopyGroceries}
                disabled={weekGroceries.length === 0}
                className="min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF] disabled:opacity-45 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy list
              </button>
              <button
                type="button"
                onClick={handleClearCheckedGroceries}
                disabled={!weekGroceries.some((g) => g.checked)}
                className="min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF] disabled:opacity-45 whitespace-nowrap"
              >
                Clear checked
              </button>
            </div>
          </div>

          <form onSubmit={handleAddCustomGrocery} className="flex gap-2">
            <input
              type="text"
              maxLength={100}
              value={newGroceryName}
              onChange={(e) => setNewGroceryName(e.target.value)}
              placeholder="Add custom item (e.g., Olive oil, Greek yogurt)"
              className="flex-1 min-h-[42px] px-3.5 rounded-lg bg-white dark:bg-[#121727] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF] focus:outline-none focus:ring-2 focus:ring-[#1F5E45] dark:focus:ring-[#9B6CFF]"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] bg-white dark:bg-[#121727] text-sm font-medium text-[#141916] dark:text-[#F4F5FF] hover:bg-[#F2F4F2] dark:hover:bg-[#1B2236] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add item
            </button>
          </form>

          {weekGroceries.length === 0 ? (
            <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-10 text-center">
              <p className="text-sm font-medium text-[#141916] dark:text-[#F4F5FF]">
                Your grocery list for this week is empty
              </p>
              <p className="mt-1.5 text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                Add items above or click &ldquo;Generate from week&apos;s meals&rdquo; to pull every
                ingredient automatically.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              {weekGroceries.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-[#FAFBF9] dark:hover:bg-[#1B2236]"
                >
                  <button
                    type="button"
                    onClick={() => onSaveGroceryItem({ ...item, checked: !item.checked })}
                    aria-label={item.checked ? `Uncheck ${item.name}` : `Check ${item.name}`}
                    className={`min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center shrink-0 border-2 transition-colors ${
                      item.checked
                        ? 'bg-[#1F5E45] dark:bg-[#9B6CFF] border-[#1F5E45] dark:border-[#9B6CFF] text-white dark:text-[#090B14]'
                        : 'border-[#C5CCC7] dark:border-[#3B4970]'
                    }`}
                  >
                    {item.checked && <Check className="w-4 h-4" strokeWidth={2.5} />}
                  </button>
                  <span
                    className={`flex-1 text-sm ${
                      item.checked
                        ? 'line-through text-[#7B847E] dark:text-[#6D7799]'
                        : 'text-[#141916] dark:text-[#F4F5FF]'
                    }`}
                  >
                    {item.name}
                    {item.custom && (
                      <span className="ml-2 text-xs text-[#6B746E] dark:text-[#6D7799]">
                        · Custom
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteGroceryItem(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5A625D] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SAVED RECIPES TAB */}
      {subTab === 'recipes' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                Saved recipes
              </h3>
              <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-0.5">
                Build a reusable library of go-to meals to drop into any day of your weekly plan.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewRecipe}
              className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] hover:opacity-90 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              New recipe
            </button>
          </div>

          {meals.length === 0 ? (
            <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-10 text-center">
              <p className="text-sm font-medium text-[#141916] dark:text-[#F4F5FF]">
                No saved recipes yet
              </p>
              <p className="mt-1.5 text-xs text-[#5A625D] dark:text-[#9EA7C7] max-w-md mx-auto">
                Save your favorite breakfasts, lunches, dinners, and snacks here for one-click meal
                planning.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={openNewRecipe}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14]"
                >
                  Create recipe
                </button>
                <button
                  type="button"
                  onClick={() => onLoadStarterMealWeek(weekStart)}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF]"
                >
                  Load starter recipes &amp; week
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {meals.map((recipe) => (
                <div
                  key={recipe.id}
                  className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 flex flex-col gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF] truncate">
                        {recipe.title}
                      </h4>
                      <p className="mt-1 text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                        <span>{slotLabel(recipe.slot)}</span> ·{' '}
                        <span className="font-mono tabular-nums">{recipe.prepMinutes} min</span> ·{' '}
                        <span className="font-mono tabular-nums">
                          {recipe.servings} serving{recipe.servings === 1 ? '' : 's'}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditRecipe(recipe)}
                        aria-label={`Edit ${recipe.title}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5A625D] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDelete({ kind: 'recipe', id: recipe.id, title: recipe.title })
                        }
                        aria-label={`Delete ${recipe.title}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5A625D] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1515] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="font-mono text-xs tabular-nums text-[#141916] dark:text-[#F4F5FF]">
                    {recipe.calories} kcal · {recipe.proteinGrams}g protein · {recipe.carbsGrams}g carbs ·{' '}
                    {recipe.fatGrams}g fat
                  </p>

                  {recipe.ingredients.length > 0 && (
                    <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] line-clamp-2">
                      Ingredients: {recipe.ingredients.join(', ')}
                    </p>
                  )}

                  <div className="mt-auto pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => {
                        setAssigningRecipe(recipe);
                        setAssignDate(dateKey(weekStart));
                        setAssignSlot(recipe.slot);
                      }}
                      className="min-h-[38px] w-full px-3 rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs font-medium text-[#1F5E45] dark:text-[#9B6CFF] hover:bg-[#ECF3F0] dark:hover:bg-[#1E1736] transition-colors"
                    >
                      Assign to day
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ADD / EDIT MEAL PLAN MODAL */}
      {editingPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060D]/60 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitPlan}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                {isNewPlan ? 'Add planned meal' : 'Edit planned meal'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-[#5A625D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isNewPlan && meals.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Start from saved recipe (optional)
                </label>
                <select
                  value={editingPlan.mealId}
                  onChange={(e) => applySavedRecipeToPlan(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
                >
                  <option value="">Custom meal...</option>
                  {meals.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title} ({m.calories} kcal)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={editingPlan.date}
                  onChange={(e) => setEditingPlan({ ...editingPlan, date: e.target.value })}
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Meal slot
                </label>
                <select
                  value={editingPlan.slot}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, slot: e.target.value as MealSlot })
                  }
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
                >
                  {MEAL_SLOTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Meal title
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.titleMax}
                value={editingPlan.title}
                onChange={(e) => setEditingPlan({ ...editingPlan, title: e.target.value })}
                placeholder="Lemon Herb Salmon Bowl"
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Calories
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={editingPlan.calories}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, calories: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Protein (g)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={editingPlan.proteinGrams}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, proteinGrams: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Carbs (g)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={editingPlan.carbsGrams}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, carbsGrams: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Fat (g)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={editingPlan.fatGrams}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, fatGrams: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Prep time (min)
                </label>
                <input
                  type="number"
                  min={0}
                  max={480}
                  value={editingPlan.prepMinutes}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, prepMinutes: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Prep reward pts
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={editingPlan.pointsReward}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, pointsReward: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Ingredients (one per line or comma-separated)
              </label>
              <textarea
                rows={3}
                value={planIngredientsText}
                onChange={(e) => setPlanIngredientsText(e.target.value)}
                placeholder={'Salmon fillet\nQuinoa\nBroccoli florets\nLemon'}
                className="w-full px-3 py-2 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Prep notes (optional)
              </label>
              <input
                type="text"
                maxLength={LIMITS.notesMax}
                value={editingPlan.notes}
                onChange={(e) => setEditingPlan({ ...editingPlan, notes: e.target.value })}
                placeholder="Roast broccoli at 200C for 18 min"
                className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            {isNewPlan && (
              <label className="flex items-center gap-2.5 text-sm text-[#141916] dark:text-[#F4F5FF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAlsoAsRecipe}
                  onChange={(e) => setSaveAlsoAsRecipe(e.target.checked)}
                  className="w-4 h-4 accent-[#1F5E45]"
                />
                Save to my reusable recipes library
              </label>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E4E7E4] dark:border-[#242D47]">
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14]"
              >
                {saving ? 'Saving...' : isNewPlan ? 'Add meal' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD / EDIT RECIPE MODAL */}
      {editingRecipe && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060D]/60 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitRecipe}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                {isNewRecipe ? 'New saved recipe' : 'Edit recipe'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingRecipe(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-[#5A625D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Recipe title
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.titleMax}
                value={editingRecipe.title}
                onChange={(e) => setEditingRecipe({ ...editingRecipe, title: e.target.value })}
                placeholder="Mediterranean Chickpea Bowl"
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Default slot
                </label>
                <select
                  value={editingRecipe.slot}
                  onChange={(e) =>
                    setEditingRecipe({ ...editingRecipe, slot: e.target.value as MealSlot })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
                >
                  {MEAL_SLOTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Prep (min)
                </label>
                <input
                  type="number"
                  min={0}
                  max={480}
                  value={editingRecipe.prepMinutes}
                  onChange={(e) =>
                    setEditingRecipe({ ...editingRecipe, prepMinutes: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Servings
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={editingRecipe.servings}
                  onChange={(e) =>
                    setEditingRecipe({ ...editingRecipe, servings: Number(e.target.value) || 1 })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Calories
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={editingRecipe.calories}
                  onChange={(e) =>
                    setEditingRecipe({ ...editingRecipe, calories: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Protein (g)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={editingRecipe.proteinGrams}
                  onChange={(e) =>
                    setEditingRecipe({
                      ...editingRecipe,
                      proteinGrams: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Carbs (g)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={editingRecipe.carbsGrams}
                  onChange={(e) =>
                    setEditingRecipe({ ...editingRecipe, carbsGrams: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Fat (g)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={editingRecipe.fatGrams}
                  onChange={(e) =>
                    setEditingRecipe({ ...editingRecipe, fatGrams: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Ingredients (one per line or comma-separated)
              </label>
              <textarea
                rows={4}
                value={recipeIngredientsText}
                onChange={(e) => setRecipeIngredientsText(e.target.value)}
                placeholder={'Canned chickpeas\nCucumber\nCherry tomatoes\nFeta cheese'}
                className="w-full px-3 py-2 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Notes (optional)
              </label>
              <input
                type="text"
                maxLength={LIMITS.notesMax}
                value={editingRecipe.notes}
                onChange={(e) => setEditingRecipe({ ...editingRecipe, notes: e.target.value })}
                placeholder="Stores well for up to 4 days"
                className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E4E7E4] dark:border-[#242D47]">
              <button
                type="button"
                onClick={() => setEditingRecipe(null)}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14]"
              >
                {saving ? 'Saving...' : isNewRecipe ? 'Save recipe' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ASSIGN RECIPE MODAL */}
      {assigningRecipe && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060D]/60 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmAssignRecipe}
            className="w-full max-w-md rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                Assign to meal plan
              </h3>
              <button
                type="button"
                onClick={() => setAssigningRecipe(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-[#5A625D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#5A625D] dark:text-[#9EA7C7]">
              Add <span className="font-medium text-[#141916] dark:text-[#F4F5FF]">{assigningRecipe.title}</span> to your calendar.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={assignDate}
                  onChange={(e) => setAssignDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Slot
                </label>
                <select
                  value={assignSlot}
                  onChange={(e) => setAssignSlot(e.target.value as MealSlot)}
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
                >
                  {MEAL_SLOTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2 border-t border-[#E4E7E4] dark:border-[#242D47]">
              <button
                type="button"
                onClick={() => setAssigningRecipe(null)}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14]"
              >
                {saving ? 'Adding...' : 'Add to plan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD / EDIT PREP TASK MODAL */}
      {editingPrep && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060D]/60 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitPrep}
            className="w-full max-w-lg rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                {isNewPrep ? 'Add prep task' : 'Edit prep task'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPrep(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-[#5A625D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Prep task title
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.titleMax}
                value={editingPrep.title}
                onChange={(e) => setEditingPrep({ ...editingPrep, title: e.target.value })}
                placeholder="Sunday afternoon grain & veggie prep"
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Day
                </label>
                <select
                  value={editingPrep.scheduledDay}
                  onChange={(e) =>
                    setEditingPrep({ ...editingPrep, scheduledDay: Number(e.target.value) })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
                >
                  {DAY_LABELS.map((label, idx) => (
                    <option key={label} value={idx}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Start time
                </label>
                <input
                  type="time"
                  value={editingPrep.scheduledTime}
                  onChange={(e) =>
                    setEditingPrep({ ...editingPrep, scheduledTime: e.target.value })
                  }
                  className="w-full min-h-[40px] px-2 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Duration (m)
                </label>
                <input
                  type="number"
                  min={5}
                  max={480}
                  value={editingPrep.durationMinutes}
                  onChange={(e) =>
                    setEditingPrep({
                      ...editingPrep,
                      durationMinutes: Number(e.target.value) || 30,
                    })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1">
                  Points
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={editingPrep.pointsReward}
                  onChange={(e) =>
                    setEditingPrep({ ...editingPrep, pointsReward: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Notes (optional)
              </label>
              <input
                type="text"
                maxLength={LIMITS.descMax}
                value={editingPrep.notes}
                onChange={(e) => setEditingPrep({ ...editingPrep, notes: e.target.value })}
                placeholder="Cook quinoa, roast trays, portion containers"
                className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-[#E4E7E4] dark:border-[#242D47]">
              <button
                type="button"
                onClick={() => setEditingPrep(null)}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14]"
              >
                {saving ? 'Saving...' : isNewPrep ? 'Add task' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={
          confirmDelete?.kind === 'recipe'
            ? 'Delete saved recipe?'
            : confirmDelete?.kind === 'prep'
              ? 'Delete prep task?'
              : 'Remove planned meal?'
        }
        description={
          confirmDelete
            ? `Remove "${confirmDelete.title}"? ${
                confirmDelete.kind === 'recipe'
                  ? 'Meals already added to your weekly plan will stay intact.'
                  : 'This action cannot be undone.'
              }`
            : ''
        }
        confirmLabel="Remove"
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          const target = confirmDelete;
          setConfirmDelete(null);
          if (target.kind === 'plan') {
            await onDeleteMealPlanEntry(target.id);
          } else if (target.kind === 'prep') {
            await onDeletePrepTask(target.id);
          } else {
            await onDeleteMealRecipe(target.id);
          }
        }}
      />
    </div>
  );
};
