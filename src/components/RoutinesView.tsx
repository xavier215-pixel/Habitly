import React, { useState } from 'react';
import { CalendarPlus, Check, Download, Edit3, Plus, Trash2, X } from 'lucide-react';
import {
  DAY_LABELS,
  Habit,
  HabitLog,
  LIMITS,
  Routine,
  TimeOfDay,
} from '../types';
import { makeId } from '../lib/dataService';
import { todayKey } from '../lib/streaks';
import { ConfirmDialog } from './ConfirmDialog';

interface RoutinesViewProps {
  userId: string;
  routines: Routine[];
  habits: Habit[];
  habitLogs: HabitLog[];
  onSaveRoutine: (routine: Routine) => Promise<void>;
  onDeleteRoutine: (routineId: string) => Promise<void>;
  onToggleHabit: (habit: Habit, dateStr: string, completed: boolean) => Promise<void>;
  onSyncRoutineToGoogle: (routine: Routine) => void;
  onExportAppleIcs: () => void;
  onAddStarterRoutine: () => Promise<void>;
}

const ROUTINE_COVER = '/src/assets/images/routine_morning_cover_1798513420207.jpg';

const TIME_SLOTS: { value: TimeOfDay; label: string }[] = [
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'evening', label: 'Evening' },
  { value: 'anytime', label: 'Anytime' },
];

export const RoutinesView: React.FC<RoutinesViewProps> = ({
  userId,
  routines,
  habits,
  habitLogs,
  onSaveRoutine,
  onDeleteRoutine,
  onToggleHabit,
  onSyncRoutineToGoogle,
  onExportAppleIcs,
  onAddStarterRoutine,
}) => {
  const [editing, setEditing] = useState<Routine | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Routine | null>(null);
  const [coverFailed, setCoverFailed] = useState(false);

  const today = todayKey();
  const completedToday = new Set(
    habitLogs.filter((l) => l.date === today && l.completed).map((l) => l.habitId)
  );
  const activeHabits = habits.filter((h) => !h.archived);

  const openNew = () => {
    setIsNew(true);
    setEditing({
      id: makeId('routine'),
      ownerId: userId,
      title: '',
      description: '',
      timeOfDay: 'morning',
      startTime: '07:00',
      reminderEnabled: true,
      daysOfWeek: [1, 2, 3, 4, 5],
      habitIds: activeHabits.slice(0, 3).map((h) => h.id),
      bonusPoints: 25,
      googleEventId: '',
    });
  };

  const openEdit = (r: Routine) => {
    setIsNew(false);
    setEditing({ ...r, daysOfWeek: [...r.daysOfWeek], habitIds: [...r.habitIds] });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.title.trim()) return;
    setSaving(true);
    try {
      await onSaveRoutine(editing);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Editorial Cover Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-[#E4E7E4] dark:border-[#242D47] h-48 sm:h-56 bg-[#E8ECE9] dark:bg-[#121727]">
        {!coverFailed ? (
          <img
            src={ROUTINE_COVER}
            alt="Minimalist morning routine setup with glass carafe and pour-over coffee"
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
              <h2 className="font-display text-2xl font-bold text-white">Daily routines</h2>
              <p className="mt-1 text-sm text-white/85 max-w-lg">
                Chain habits into repeatable morning, afternoon, and evening sequences with bonus
                reward points.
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
                onClick={openNew}
                className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg bg-white text-[#141916] hover:bg-white/90 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                New routine
              </button>
            </div>
          </div>
        </div>
      </div>

      {routines.length === 0 ? (
        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-10 text-center">
          <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
            Build your first daily routine
          </h3>
          <p className="mt-2 text-sm text-[#5A625D] dark:text-[#9EA7C7] max-w-md mx-auto">
            Group your morning, afternoon, or evening habits so they appear on your calendar as one
            focused block.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={openNew}
              className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14]"
            >
              Create routine
            </button>
            <button
              type="button"
              onClick={onAddStarterRoutine}
              className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF]"
            >
              Add morning routine template
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {routines.map((routine) => {
            const linked = routine.habitIds
              .map((id) => activeHabits.find((h) => h.id === id))
              .filter((h): h is Habit => Boolean(h));
            const doneCount = linked.filter((h) => completedToday.has(h.id)).length;
            const pct = linked.length > 0 ? Math.round((doneCount / linked.length) * 100) : 0;

            return (
              <div
                key={routine.id}
                className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 flex flex-col gap-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF] truncate">
                      {routine.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                      <span className="capitalize">{routine.timeOfDay}</span> ·{' '}
                      <span className="font-mono tabular-nums">{routine.startTime}</span> · +
                      <span className="font-mono tabular-nums">{routine.bonusPoints}</span> bonus pts
                      {routine.googleEventId ? ' · Synced to Google' : ''}
                    </p>
                    {routine.description && (
                      <p className="mt-2 text-sm text-[#5A625D] dark:text-[#9EA7C7]">
                        {routine.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSyncRoutineToGoogle(routine)}
                      title="Sync to Google Calendar"
                      aria-label={`Sync ${routine.title} to Google Calendar`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]"
                    >
                      <CalendarPlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(routine)}
                      aria-label={`Edit ${routine.title}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(routine)}
                      aria-label={`Delete ${routine.title}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1515] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Progress bar */}
                <div>
                  <div className="flex items-center justify-between text-xs text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                    <span>Today&apos;s progress</span>
                    <span className="font-mono tabular-nums">
                      {doneCount}/{linked.length} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-black/[0.05] dark:bg-[#1B2236]/75 backdrop-blur-md overflow-hidden">
                    <div
                      className="h-full bg-[#1F5E45] dark:bg-[#9B6CFF] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Habit checklist */}
                {linked.length === 0 ? (
                  <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                    No habits linked yet. Edit this routine to attach habits.
                  </p>
                ) : (
                  <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                    {linked.map((habit) => {
                      const done = completedToday.has(habit.id);
                      return (
                        <button
                          key={habit.id}
                          type="button"
                          onClick={() => onToggleHabit(habit, today, !done)}
                          className="w-full py-2.5 flex items-center gap-3 text-left hover:opacity-85 transition-opacity"
                        >
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                              done
                                ? 'bg-[#1F5E45] dark:bg-[#9B6CFF] border-[#1F5E45] dark:border-[#9B6CFF] text-white dark:text-[#090B14]'
                                : 'border-[#C5CCC7] dark:border-[#3B4970]'
                            }`}
                          >
                            {done && <Check className="w-3 h-3" strokeWidth={2.5} />}
                          </span>
                          <span
                            className={`text-sm flex-1 truncate ${
                              done
                                ? 'line-through text-[#7B847E] dark:text-[#6D7799]'
                                : 'text-[#141916] dark:text-[#F4F5FF]'
                            }`}
                          >
                            {habit.title}
                          </span>
                          <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
                            {habit.durationMinutes}m
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                  Days:{' '}
                  {routine.daysOfWeek.length === 7 || routine.daysOfWeek.length === 0
                    ? 'Every day'
                    : routine.daysOfWeek.map((d) => DAY_LABELS[d]).join(', ')}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060D]/60 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 shadow-xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                {isNew ? 'Create routine' : 'Edit routine'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-[#5A625D] dark:text-[#9EA7C7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Routine title
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.titleMax}
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  placeholder="Morning Grounding"
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Description
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.descMax}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  placeholder="Hydrate, stretch, and plan top 3 priorities"
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                    Time of day
                  </label>
                  <select
                    value={editing.timeOfDay}
                    onChange={(e) =>
                      setEditing({ ...editing, timeOfDay: e.target.value as TimeOfDay })
                    }
                    className="w-full min-h-[42px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
                  >
                    {TIME_SLOTS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                    Start time
                  </label>
                  <input
                    type="time"
                    value={editing.startTime}
                    onChange={(e) => setEditing({ ...editing, startTime: e.target.value })}
                    className="w-full min-h-[42px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                    Bonus pts
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={editing.bonusPoints}
                    onChange={(e) =>
                      setEditing({ ...editing, bonusPoints: Number(e.target.value) || 0 })
                    }
                    className="w-full min-h-[42px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-2">
                  Repeat days
                </label>
                <div className="grid grid-cols-7 gap-1.5">
                  {DAY_LABELS.map((label, idx) => {
                    const selected = editing.daysOfWeek.includes(idx);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          const next = selected
                            ? editing.daysOfWeek.filter((d) => d !== idx)
                            : [...editing.daysOfWeek, idx].sort();
                          setEditing({ ...editing, daysOfWeek: next });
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

              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-2">
                  Habits in this routine
                </label>
                {activeHabits.length === 0 ? (
                  <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                    Create habits in Today first, then link them here.
                  </p>
                ) : (
                  <div className="max-h-40 overflow-y-auto border border-[#E4E7E4] dark:border-[#242D47] rounded-lg divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                    {activeHabits.map((h) => {
                      const checked = editing.habitIds.includes(h.id);
                      return (
                        <label
                          key={h.id}
                          className="flex items-center gap-3 px-3 py-2.5 text-sm text-[#141916] dark:text-[#F4F5FF] cursor-pointer hover:bg-[#F7F8F7] dark:hover:bg-[#1B2236]"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = checked
                                ? editing.habitIds.filter((id) => id !== h.id)
                                : [...editing.habitIds, h.id].slice(0, LIMITS.maxRoutineHabits);
                              setEditing({ ...editing, habitIds: next });
                            }}
                            className="w-4 h-4 accent-[#1F5E45]"
                          />
                          <span className="truncate flex-1">{h.title}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E4E7E4] dark:border-[#242D47]">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14]"
              >
                {saving ? 'Saving...' : isNew ? 'Create routine' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete routine?"
        description={
          confirmDelete
            ? `Delete "${confirmDelete.title}"? Your individual habits will remain intact.`
            : ''
        }
        confirmLabel="Delete routine"
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          const id = confirmDelete.id;
          setConfirmDelete(null);
          await onDeleteRoutine(id);
        }}
      />
    </div>
  );
};
