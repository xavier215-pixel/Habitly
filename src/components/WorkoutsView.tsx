import React, { useEffect, useState } from 'react';
import {
  CalendarPlus,
  Check,
  Edit3,
  Play,
  Plus,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import {
  DAY_LABELS,
  ExerciseItem,
  LIMITS,
  WORKOUT_FOCUSES,
  WorkoutFocus,
  WorkoutLog,
  WorkoutRoutine,
} from '../types';
import { makeId } from '../lib/dataService';
import { todayKey } from '../lib/streaks';
import { ConfirmDialog } from './ConfirmDialog';

interface WorkoutsViewProps {
  userId: string;
  workouts: WorkoutRoutine[];
  workoutLogs: WorkoutLog[];
  onSaveWorkout: (workout: WorkoutRoutine) => Promise<void>;
  onDeleteWorkout: (workoutId: string) => Promise<void>;
  onLogWorkout: (log: WorkoutLog) => Promise<void>;
  onSyncWorkoutToGoogle: (workout: WorkoutRoutine) => void;
  onAddStarterWorkout: () => Promise<void>;
}

const WORKOUT_COVER = '/src/assets/images/workout_studio_cover_1798513419818.jpg';

const emptyExercise = (): ExerciseItem => ({
  name: '',
  sets: 3,
  reps: '10',
  restSeconds: 60,
  notes: '',
});

export const WorkoutsView: React.FC<WorkoutsViewProps> = ({
  userId,
  workouts,
  workoutLogs,
  onSaveWorkout,
  onDeleteWorkout,
  onLogWorkout,
  onSyncWorkoutToGoogle,
  onAddStarterWorkout,
}) => {
  const [editing, setEditing] = useState<WorkoutRoutine | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<WorkoutRoutine | null>(null);
  const [activeSession, setActiveSession] = useState<WorkoutRoutine | null>(null);
  const [checkedEx, setCheckedEx] = useState<Record<number, boolean>>({});
  const [sessionNotes, setSessionNotes] = useState('');
  const [restSecondsLeft, setRestSecondsLeft] = useState<number>(0);
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    if (restSecondsLeft <= 0) return;
    const t = setTimeout(() => setRestSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [restSecondsLeft]);

  const openNew = () => {
    setIsNew(true);
    setEditing({
      id: makeId('workout'),
      ownerId: userId,
      title: '',
      description: '',
      focus: 'strength',
      scheduledDays: [1, 3, 5],
      scheduledTime: '07:30',
      durationMinutes: 45,
      reminderEnabled: true,
      pointsReward: 40,
      exercises: [
        { name: 'Goblet Squats', sets: 3, reps: '12', restSeconds: 60, notes: '' },
        { name: 'Push-Ups', sets: 3, reps: '12', restSeconds: 45, notes: '' },
      ],
      googleEventId: '',
    });
  };

  const openEdit = (w: WorkoutRoutine) => {
    setIsNew(false);
    setEditing({
      ...w,
      scheduledDays: [...w.scheduledDays],
      exercises: w.exercises.map((ex) => ({ ...ex })),
    });
  };

  const startSession = (w: WorkoutRoutine) => {
    setActiveSession(w);
    setCheckedEx({});
    setSessionNotes('');
    setRestSecondsLeft(0);
  };

  const finishSession = async () => {
    if (!activeSession) return;
    const done = Object.values(checkedEx).filter(Boolean).length;
    setSaving(true);
    try {
      await onLogWorkout({
        id: makeId('wlog'),
        ownerId: userId,
        workoutId: activeSession.id,
        workoutTitle: activeSession.title,
        date: todayKey(),
        durationMinutes: activeSession.durationMinutes,
        completedExercises: done,
        totalExercises: activeSession.exercises.length,
        pointsAwarded: activeSession.pointsReward,
        notes: sessionNotes,
      });
      setActiveSession(null);
      setRestSecondsLeft(0);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.title.trim()) return;
    setSaving(true);
    try {
      const filteredExercises = editing.exercises.filter((ex) => ex.name.trim().length > 0);
      await onSaveWorkout({ ...editing, exercises: filteredExercises });
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const recentLogs = [...workoutLogs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

  return (
    <div className="space-y-8">
      {/* Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-[#E4E7E4] dark:border-[#242D47] h-48 sm:h-56 bg-[#E8ECE9] dark:bg-[#121727]">
        {!coverFailed ? (
          <img
            src={WORKOUT_COVER}
            alt="Minimalist strength studio with matte kettlebell and wooden dumbbells"
            referrerPolicy="no-referrer"
            onError={() => setCoverFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#1B2236] to-[#121727]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex flex-col justify-end p-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Workout routines</h2>
              <p className="mt-1 text-sm text-white/85 max-w-lg">
                Structure sets, reps, and rest intervals, then log completed sessions to earn
                reward points.
              </p>
            </div>
            <button
              type="button"
              onClick={openNew}
              className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg bg-white text-[#141916] hover:bg-white/90 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New workout
            </button>
          </div>
        </div>
      </div>

      {/* Active Workout Session */}
      {activeSession && (
        <div className="rounded-xl bg-white dark:bg-[#121727] border border-[#1F5E45] dark:border-[#9B6CFF] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#1F5E45] dark:text-[#9B6CFF]">
                Active session
              </p>
              <h3 className="font-display text-xl font-semibold text-[#141916] dark:text-[#F4F5FF]">
                {activeSession.title}
              </h3>
            </div>
            <div className="flex items-center gap-3">
              {restSecondsLeft > 0 && (
                <div className="px-3 py-1.5 rounded-lg bg-[#ECF3F0] dark:bg-[#1E1736] text-[#1F5E45] dark:text-[#9B6CFF] font-mono text-sm tabular-nums inline-flex items-center gap-2">
                  <Timer className="w-4 h-4" />
                  Rest {restSecondsLeft}s
                </div>
              )}
              <button
                type="button"
                onClick={() => setActiveSession(null)}
                className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7]"
              >
                Cancel
              </button>
            </div>
          </div>

          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
            {activeSession.exercises.map((ex, idx) => {
              const done = Boolean(checkedEx[idx]);
              return (
                <div
                  key={`${ex.name}-${idx}`}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <button
                    type="button"
                    onClick={() => {
                      const next = !done;
                      setCheckedEx((prev) => ({ ...prev, [idx]: next }));
                      if (next && ex.restSeconds > 0) setRestSecondsLeft(ex.restSeconds);
                    }}
                    className="flex items-center gap-3 text-left flex-1 min-w-0"
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center border-2 shrink-0 ${
                        done
                          ? 'bg-[#1F5E45] dark:bg-[#9B6CFF] border-[#1F5E45] dark:border-[#9B6CFF] text-white dark:text-[#090B14]'
                          : 'border-[#C5CCC7] dark:border-[#3B4970]'
                      }`}
                    >
                      {done && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium truncate ${
                          done
                            ? 'line-through text-[#7B847E] dark:text-[#6D7799]'
                            : 'text-[#141916] dark:text-[#F4F5FF]'
                        }`}
                      >
                        {ex.name}
                      </p>
                      <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] font-mono tabular-nums">
                        {ex.sets} sets × {ex.reps} · {ex.restSeconds}s rest
                      </p>
                    </div>
                  </button>
                  {ex.restSeconds > 0 && (
                    <button
                      type="button"
                      onClick={() => setRestSecondsLeft(ex.restSeconds)}
                      className="min-h-[36px] px-2.5 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7] hover:text-[#141916] dark:hover:text-[#F4F5FF] whitespace-nowrap"
                    >
                      Rest timer
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
            <input
              type="text"
              maxLength={LIMITS.notesMax}
              value={sessionNotes}
              onChange={(e) => setSessionNotes(e.target.value)}
              placeholder="Optional session notes (weights, energy, PRs)"
              className="flex-1 min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
            />
            <button
              type="button"
              onClick={finishSession}
              disabled={saving}
              className="min-h-[42px] px-5 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] hover:opacity-90 whitespace-nowrap"
            >
              {saving ? 'Logging...' : `Complete (+${activeSession.pointsReward} pts)`}
            </button>
          </div>
        </div>
      )}

      {/* Workouts Grid */}
      {workouts.length === 0 ? (
        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-10 text-center">
          <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
            Create your first workout routine
          </h3>
          <p className="mt-2 text-sm text-[#5A625D] dark:text-[#9EA7C7] max-w-md mx-auto">
            Design strength, cardio, mobility, or HIIT sessions with exercise lists and sync them
            directly to Google Calendar.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={openNew}
              className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14]"
            >
              Create workout
            </button>
            <button
              type="button"
              onClick={onAddStarterWorkout}
              className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF]"
            >
              Add full-body template
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {workouts.map((w) => {
            const focusLabel =
              WORKOUT_FOCUSES.find((f) => f.value === w.focus)?.label || w.focus;
            return (
              <div
                key={w.id}
                className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF] truncate">
                      {w.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                      {focusLabel} ·{' '}
                      <span className="font-mono tabular-nums">{w.durationMinutes} min</span> ·{' '}
                      <span className="font-mono tabular-nums">{w.scheduledTime}</span> · +
                      <span className="font-mono tabular-nums">{w.pointsReward}</span> pts
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSyncWorkoutToGoogle(w)}
                      aria-label={`Sync ${w.title} to Google Calendar`}
                      title="Sync to Google Calendar"
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]"
                    >
                      <CalendarPlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(w)}
                      aria-label={`Edit ${w.title}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(w)}
                      aria-label={`Delete ${w.title}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1515] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {w.description && (
                  <p className="text-sm text-[#5A625D] dark:text-[#9EA7C7]">{w.description}</p>
                )}

                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07] border-t border-black/[0.06] dark:border-white/[0.08]">
                  {w.exercises.map((ex, i) => (
                    <div
                      key={`${ex.name}-${i}`}
                      className="py-2 flex items-center justify-between gap-4 text-sm"
                    >
                      <span className="text-[#141916] dark:text-[#F4F5FF] truncate">{ex.name}</span>
                      <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA7C7] shrink-0">
                        {ex.sets} × {ex.reps}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-auto pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3">
                  <span className="text-xs text-[#5A625D] dark:text-[#9EA7C7] truncate">
                    {w.scheduledDays.length === 0
                      ? 'Flexible'
                      : w.scheduledDays.map((d) => DAY_LABELS[d]).join(', ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => startSession(w)}
                    className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] hover:opacity-90 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Start session
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Recent logged sessions */}
      {recentLogs.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
            Recent workout sessions
          </h3>
          <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E4E7E4] dark:border-[#242D47] text-left text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                  <th className="px-4 py-3 font-medium">Workout</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium text-right">Exercises</th>
                  <th className="px-4 py-3 font-medium text-right">Duration</th>
                  <th className="px-4 py-3 font-medium text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {recentLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAFBF9] dark:hover:bg-[#1B2236]">
                    <td className="px-4 py-3 font-medium text-[#141916] dark:text-[#F4F5FF]">
                      {log.workoutTitle}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
                      {log.date}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-right text-[#5A625D] dark:text-[#9EA7C7]">
                      {log.completedExercises}/{log.totalExercises}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-right text-[#5A625D] dark:text-[#9EA7C7]">
                      {log.durationMinutes} min
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-right text-[#1F5E45] dark:text-[#9B6CFF]">
                      +{log.pointsAwarded}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 shadow-xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                {isNew ? 'Create workout routine' : 'Edit workout routine'}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Workout title
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.titleMax}
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  placeholder="Upper Body Strength"
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Focus
                </label>
                <select
                  value={editing.focus}
                  onChange={(e) =>
                    setEditing({ ...editing, focus: e.target.value as WorkoutFocus })
                  }
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
                >
                  {WORKOUT_FOCUSES.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Start time
                </label>
                <input
                  type="time"
                  value={editing.scheduledTime}
                  onChange={(e) => setEditing({ ...editing, scheduledTime: e.target.value })}
                  className="w-full min-h-[42px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Duration (min)
                </label>
                <input
                  type="number"
                  min={5}
                  max={300}
                  value={editing.durationMinutes}
                  onChange={(e) =>
                    setEditing({ ...editing, durationMinutes: Number(e.target.value) || 45 })
                  }
                  className="w-full min-h-[42px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Points reward
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={editing.pointsReward}
                  onChange={(e) =>
                    setEditing({ ...editing, pointsReward: Number(e.target.value) || 40 })
                  }
                  className="w-full min-h-[42px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-2">
                Scheduled days
              </label>
              <div className="grid grid-cols-7 gap-1.5">
                {DAY_LABELS.map((label, idx) => {
                  const selected = editing.scheduledDays.includes(idx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        const next = selected
                          ? editing.scheduledDays.filter((d) => d !== idx)
                          : [...editing.scheduledDays, idx].sort();
                        setEditing({ ...editing, scheduledDays: next });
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

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7]">
                  Exercises ({editing.exercises.length}/{LIMITS.maxExercises})
                </label>
                <button
                  type="button"
                  onClick={() => {
                    if (editing.exercises.length >= LIMITS.maxExercises) return;
                    setEditing({ ...editing, exercises: [...editing.exercises, emptyExercise()] });
                  }}
                  className="text-xs font-medium text-[#1F5E45] dark:text-[#9B6CFF] hover:underline"
                >
                  + Add exercise
                </button>
              </div>
              <div className="space-y-2">
                {editing.exercises.map((ex, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      placeholder="Exercise name"
                      maxLength={80}
                      value={ex.name}
                      onChange={(e) => {
                        const next = [...editing.exercises];
                        next[idx] = { ...ex, name: e.target.value };
                        setEditing({ ...editing, exercises: next });
                      }}
                      className="col-span-5 min-h-[38px] px-2.5 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs text-[#141916] dark:text-[#F4F5FF]"
                    />
                    <input
                      type="number"
                      min={1}
                      max={50}
                      title="Sets"
                      value={ex.sets}
                      onChange={(e) => {
                        const next = [...editing.exercises];
                        next[idx] = { ...ex, sets: Number(e.target.value) || 3 };
                        setEditing({ ...editing, exercises: next });
                      }}
                      className="col-span-2 min-h-[38px] px-2 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                    />
                    <input
                      type="text"
                      placeholder="Reps"
                      maxLength={30}
                      value={ex.reps}
                      onChange={(e) => {
                        const next = [...editing.exercises];
                        next[idx] = { ...ex, reps: e.target.value };
                        setEditing({ ...editing, exercises: next });
                      }}
                      className="col-span-2 min-h-[38px] px-2 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                    />
                    <input
                      type="number"
                      min={0}
                      max={600}
                      title="Rest seconds"
                      value={ex.restSeconds}
                      onChange={(e) => {
                        const next = [...editing.exercises];
                        next[idx] = { ...ex, restSeconds: Number(e.target.value) || 0 };
                        setEditing({ ...editing, exercises: next });
                      }}
                      className="col-span-2 min-h-[38px] px-2 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          exercises: editing.exercises.filter((_, i) => i !== idx),
                        })
                      }
                      aria-label="Remove exercise"
                      className="col-span-1 flex items-center justify-center text-[#5A625D] hover:text-[#B91C1C]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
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
                {saving ? 'Saving...' : isNew ? 'Create workout' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete workout routine?"
        description={
          confirmDelete
            ? `Delete "${confirmDelete.title}"? Past session logs will remain in your history.`
            : ''
        }
        confirmLabel="Delete workout"
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          const id = confirmDelete.id;
          setConfirmDelete(null);
          await onDeleteWorkout(id);
        }}
      />
    </div>
  );
};
