import React, { useState } from 'react';
import { Bell, Plus, Trash2, X } from 'lucide-react';
import {
  DAY_LABELS,
  Habit,
  LIMITS,
  ReminderRule,
  Routine,
  WorkoutRoutine,
} from '../types';
import { makeId } from '../lib/dataService';
import {
  getNotificationPermission,
  requestNotificationPermission,
  sendBrowserNotification,
} from '../lib/notifications';
import { ConfirmDialog } from './ConfirmDialog';

interface RemindersViewProps {
  userId: string;
  notificationsEnabled: boolean;
  dailySummaryTime: string;
  reminders: ReminderRule[];
  habits: Habit[];
  routines: Routine[];
  workouts: WorkoutRoutine[];
  onUpdateNotificationSettings: (enabled: boolean, summaryTime: string) => Promise<void>;
  onSaveReminder: (reminder: ReminderRule) => Promise<void>;
  onDeleteReminder: (reminderId: string) => Promise<void>;
  onTriggerTestToast: (title: string, body: string) => void;
}

export const RemindersView: React.FC<RemindersViewProps> = ({
  userId,
  notificationsEnabled,
  dailySummaryTime,
  reminders,
  habits,
  routines,
  workouts,
  onUpdateNotificationSettings,
  onSaveReminder,
  onDeleteReminder,
  onTriggerTestToast,
}) => {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );
  const [summaryTime, setSummaryTime] = useState(dailySummaryTime || '08:00');
  const [editing, setEditing] = useState<ReminderRule | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ReminderRule | null>(null);
  const [saving, setSaving] = useState(false);

  const handleEnablePush = async () => {
    const res = await requestNotificationPermission();
    setPermission(res);
    const enabled = res === 'granted';
    await onUpdateNotificationSettings(enabled, summaryTime);
    if (enabled) {
      await sendBrowserNotification('Habitly reminders active', 'Daily habit alerts are turned on.');
    } else {
      onTriggerTestToast(
        'In-app reminders enabled',
        'Browser push permission is blocked, so alerts will appear inside Habitly while open.'
      );
    }
  };

  const handleTest = async () => {
    const sent = await sendBrowserNotification(
      'Habitly test reminder',
      'Time to check in on your daily routine and keep your streak going.'
    );
    onTriggerTestToast(
      sent ? 'Push notification sent' : 'Test reminder',
      'Time to check in on your daily routine and keep your streak going.'
    );
  };

  const openNew = () => {
    setEditing({
      id: makeId('rem'),
      ownerId: userId,
      title: '',
      message: '',
      time: '09:00',
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      sourceType: 'custom',
      sourceId: '',
      enabled: true,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.title.trim()) return;
    setSaving(true);
    try {
      await onSaveReminder(editing);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const scheduledHabitReminders = habits.filter((h) => !h.archived && h.reminderEnabled && h.reminderTime);
  const scheduledRoutineReminders = routines.filter((r) => r.reminderEnabled && r.startTime);
  const scheduledWorkoutReminders = workouts.filter((w) => w.reminderEnabled && w.scheduledTime);

  return (
    <div className="space-y-8">
      {/* Push Notification Control Panel */}
      <div className="rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#141916] dark:text-[#EEF2EF]">
              Push notifications &amp; daily summary
            </h2>
            <p className="mt-1 text-sm text-[#5A625D] dark:text-[#9EA8A2] max-w-xl">
              Receive browser notifications for scheduled habits, routines, and workouts. Alerts
              also appear inside Habitly whenever the app is open.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleTest}
              className="min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#323C37] text-[#141916] dark:text-[#EEF2EF] hover:bg-[#F2F4F2] dark:hover:bg-[#232A27] whitespace-nowrap"
            >
              Send test alert
            </button>
            <button
              type="button"
              onClick={handleEnablePush}
              className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#3F9E78] text-white dark:text-[#0B120F] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5" />
              {permission === 'granted' ? 'Notifications allowed' : 'Enable push'}
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-[#ECEFEC] dark:border-[#232A27] flex flex-col sm:flex-row sm:items-center gap-4">
          <label className="text-xs font-medium text-[#5A625D] dark:text-[#9EA8A2] whitespace-nowrap">
            Daily check-in time
          </label>
          <input
            type="time"
            value={summaryTime}
            onChange={(e) => setSummaryTime(e.target.value)}
            className="min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#0E1110] border border-[#D7DDD8] dark:border-[#323C37] text-sm font-mono tabular-nums text-[#141916] dark:text-[#EEF2EF] w-fit"
          />
          <button
            type="button"
            onClick={() => onUpdateNotificationSettings(notificationsEnabled, summaryTime)}
            className="min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#323C37] text-[#141916] dark:text-[#EEF2EF] hover:bg-[#F2F4F2] dark:hover:bg-[#232A27] w-fit"
          >
            Save schedule
          </button>
          <span className="text-xs text-[#5A625D] dark:text-[#9EA8A2] sm:ml-auto">
            Browser status:{' '}
            <span className="font-medium text-[#141916] dark:text-[#EEF2EF] capitalize">
              {permission}
            </span>
          </span>
        </div>
      </div>

      {/* Custom Reminders */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#EEF2EF]">
            Custom reminders
          </h3>
          <button
            type="button"
            onClick={openNew}
            className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#3F9E78] text-white dark:text-[#0B120F] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add reminder
          </button>
        </div>

        {reminders.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] p-8 text-center">
            <p className="text-sm text-[#5A625D] dark:text-[#9EA8A2]">
              No custom reminders yet. Add a standalone alert for water breaks, evening wind-down,
              or weekly check-ins.
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] divide-y divide-[#ECEFEC] dark:divide-[#232A27]">
            {reminders.map((rem) => (
              <div
                key={rem.id}
                className="px-5 py-4 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#141916] dark:text-[#EEF2EF] truncate">
                    {rem.title}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5A625D] dark:text-[#9EA8A2]">
                    <span className="font-mono tabular-nums">{rem.time}</span> ·{' '}
                    {rem.daysOfWeek.length === 7 || rem.daysOfWeek.length === 0
                      ? 'Every day'
                      : rem.daysOfWeek.map((d) => DAY_LABELS[d]).join(', ')}
                    {rem.message ? ` · ${rem.message}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSaveReminder({ ...rem, enabled: !rem.enabled })}
                    aria-pressed={rem.enabled}
                    className={`min-h-[34px] px-3 text-xs font-medium rounded-lg border transition-colors ${
                      rem.enabled
                        ? 'bg-[#ECF3F0] dark:bg-[#1A2B24] border-[#1F5E45]/30 dark:border-[#3F9E78]/40 text-[#1F5E45] dark:text-[#63C09A]'
                        : 'border-[#D7DDD8] dark:border-[#323C37] text-[#6B746E]'
                    }`}
                  >
                    {rem.enabled ? 'On' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(rem)}
                    aria-label={`Delete ${rem.title}`}
                    className="p-2 rounded-lg text-[#5A625D] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Automatic schedule reminders from habits, routines & workouts */}
      <div className="space-y-3">
        <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#EEF2EF]">
          Active schedule alerts
        </h3>
        <div className="rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] divide-y divide-[#ECEFEC] dark:divide-[#232A27]">
          {scheduledHabitReminders.length === 0 &&
          scheduledRoutineReminders.length === 0 &&
          scheduledWorkoutReminders.length === 0 ? (
            <p className="p-5 text-sm text-[#5A625D] dark:text-[#9EA8A2]">
              Turn on reminders when creating habits, routines, or workouts to see them listed here.
            </p>
          ) : (
            <>
              {scheduledHabitReminders.map((h) => (
                <div key={h.id} className="px-5 py-3 flex items-center justify-between text-sm">
                  <span className="text-[#141916] dark:text-[#EEF2EF] truncate">{h.title}</span>
                  <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA8A2]">
                    Habit · {h.reminderTime}
                  </span>
                </div>
              ))}
              {scheduledRoutineReminders.map((r) => (
                <div key={r.id} className="px-5 py-3 flex items-center justify-between text-sm">
                  <span className="text-[#141916] dark:text-[#EEF2EF] truncate">{r.title}</span>
                  <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA8A2]">
                    Routine · {r.startTime}
                  </span>
                </div>
              ))}
              {scheduledWorkoutReminders.map((w) => (
                <div key={w.id} className="px-5 py-3 flex items-center justify-between text-sm">
                  <span className="text-[#141916] dark:text-[#EEF2EF] truncate">{w.title}</span>
                  <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA8A2]">
                    Workout · {w.scheduledTime}
                  </span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Add reminder modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#EEF2EF]">
                New reminder
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close"
                className="p-1.5 text-[#5A625D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA8A2] mb-1.5">
                Title
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.titleMax}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                placeholder="Drink a glass of water"
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#0E1110] border border-[#D7DDD8] dark:border-[#323C37] text-sm text-[#141916] dark:text-[#EEF2EF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA8A2] mb-1.5">
                Message (optional)
              </label>
              <input
                type="text"
                maxLength={LIMITS.messageMax}
                value={editing.message}
                onChange={(e) => setEditing({ ...editing, message: e.target.value })}
                placeholder="Take 2 minutes to reset"
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#0E1110] border border-[#D7DDD8] dark:border-[#323C37] text-sm text-[#141916] dark:text-[#EEF2EF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA8A2] mb-1.5">
                Time
              </label>
              <input
                type="time"
                value={editing.time}
                onChange={(e) => setEditing({ ...editing, time: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#0E1110] border border-[#D7DDD8] dark:border-[#323C37] text-sm font-mono tabular-nums text-[#141916] dark:text-[#EEF2EF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA8A2] mb-2">
                Days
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
                          ? 'bg-[#1F5E45] dark:bg-[#3F9E78] border-[#1F5E45] dark:border-[#3F9E78] text-white dark:text-[#0B120F]'
                          : 'border-[#D7DDD8] dark:border-[#323C37] text-[#5A625D] dark:text-[#9EA8A2]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2 border-t border-[#E4E7E4] dark:border-[#262D29]">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#323C37] text-[#141916] dark:text-[#EEF2EF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#3F9E78] text-white dark:text-[#0B120F]"
              >
                {saving ? 'Saving...' : 'Create reminder'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete reminder?"
        description={confirmDelete ? `Remove "${confirmDelete.title}"?` : ''}
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          const id = confirmDelete.id;
          setConfirmDelete(null);
          await onDeleteReminder(id);
        }}
      />
    </div>
  );
};
