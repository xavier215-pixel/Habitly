import React, { useRef, useState } from 'react';
import { Bell, Calendar, Download, Plus, Trash2, Upload, X } from 'lucide-react';
import {
  DAY_LABELS,
  Habit,
  LIMITS,
  ReminderRule,
  Routine,
  StudyBlock,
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
  studyBlocks: StudyBlock[];
  onUpdateNotificationSettings: (enabled: boolean, summaryTime: string) => Promise<void>;
  onSaveReminder: (reminder: ReminderRule) => Promise<void>;
  onDeleteReminder: (reminderId: string) => Promise<void>;
  onExportAppleRemindersIcs: () => void;
  onImportAppleRemindersIcs: (file: File) => Promise<void>;
  onExportAppleCalendarIcs: () => void;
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
  studyBlocks,
  onUpdateNotificationSettings,
  onSaveReminder,
  onDeleteReminder,
  onExportAppleRemindersIcs,
  onImportAppleRemindersIcs,
  onExportAppleCalendarIcs,
  onTriggerTestToast,
}) => {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );
  const [summaryTime, setSummaryTime] = useState(dailySummaryTime || '08:00');
  const [editing, setEditing] = useState<ReminderRule | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ReminderRule | null>(null);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      await onImportAppleRemindersIcs(file);
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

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
      <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
              Push notifications &amp; daily summary
            </h2>
            <p className="mt-1 text-sm text-[#5A625D] dark:text-[#9EA7C7] max-w-xl">
              Receive browser notifications for scheduled habits, routines, and workouts. Alerts
              also appear inside Habitly whenever the app is open.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleTest}
              className="min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF] hover:bg-[#F2F4F2] dark:hover:bg-[#1B2236] whitespace-nowrap"
            >
              Send test alert
            </button>
            <button
              type="button"
              onClick={handleEnablePush}
              className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5" />
              {permission === 'granted' ? 'Notifications allowed' : 'Enable push'}
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center gap-4">
          <label className="text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] whitespace-nowrap">
            Daily check-in time
          </label>
          <input
            type="time"
            value={summaryTime}
            onChange={(e) => setSummaryTime(e.target.value)}
            className="min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF] w-fit"
          />
          <button
            type="button"
            onClick={() => onUpdateNotificationSettings(notificationsEnabled, summaryTime)}
            className="min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF] hover:bg-[#F2F4F2] dark:hover:bg-[#1B2236] w-fit"
          >
            Save schedule
          </button>
          <span className="text-xs text-[#5A625D] dark:text-[#9EA7C7] sm:ml-auto">
            Browser status:{' '}
            <span className="font-medium text-[#141916] dark:text-[#F4F5FF] capitalize">
              {permission}
            </span>
          </span>
        </div>
      </div>

      {/* Apple Reminders & Calendar Sync */}
      <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
              Apple Reminders &amp; Calendar sync
            </h2>
            <p className="text-sm text-[#5A625D] dark:text-[#9EA7C7] max-w-2xl">
              Export your enabled alerts, habits, routines, workouts, study blocks, and upcoming
              events as standard <span className="font-mono text-xs">.ics</span> files for Apple
              Reminders and Apple Calendar on Mac or iPhone, or import an exported list back into
              Habitly.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-[#42D9FF] shrink-0">
            {reminders.filter((r) => r.enabled).length +
              scheduledHabitReminders.length +
              scheduledRoutineReminders.length +
              scheduledWorkoutReminders.length +
              studyBlocks.length}{' '}
            items ready
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportAppleRemindersIcs}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-[#0891B2] dark:bg-[#42D9FF] text-white dark:text-[#090B14] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export to Apple Reminders
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF] hover:bg-[#F2F4F2] dark:hover:bg-[#1B2236] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            {importing ? 'Importing...' : 'Import .ics reminders'}
          </button>
          <button
            type="button"
            onClick={onExportAppleCalendarIcs}
            className="min-h-[40px] px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF] hover:bg-[#F2F4F2] dark:hover:bg-[#1B2236] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Calendar className="w-3.5 h-3.5" />
            Export Apple Calendar
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".ics,text/calendar"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        <p className="text-xs text-[#6B746E] dark:text-[#9EA7C7]/85">
          On Mac, double-click the downloaded file to add items into Reminders or Calendar. On
          iPhone, open it from Files and choose Share &rarr; Reminders or Calendar.
        </p>
      </div>

      {/* Custom Reminders */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
            Custom reminders
          </h3>
          <button
            type="button"
            onClick={openNew}
            className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add reminder
          </button>
        </div>

        {reminders.length === 0 ? (
          <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-8 text-center">
            <p className="text-sm text-[#5A625D] dark:text-[#9EA7C7]">
              No custom reminders yet. Add a standalone alert for water breaks, evening wind-down,
              or weekly check-ins.
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
            {reminders.map((rem) => (
              <div
                key={rem.id}
                className="px-5 py-4 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#141916] dark:text-[#F4F5FF] truncate">
                    {rem.title}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5A625D] dark:text-[#9EA7C7]">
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
                        ? 'bg-[#ECF3F0] dark:bg-[#1E1736] border-[#1F5E45]/30 dark:border-[#9B6CFF]/40 text-[#1F5E45] dark:text-[#9B6CFF]'
                        : 'border-[#D7DDD8] dark:border-[#2F3B5C] text-[#6B746E]'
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
        <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
          Active schedule alerts
        </h3>
        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
          {scheduledHabitReminders.length === 0 &&
          scheduledRoutineReminders.length === 0 &&
          scheduledWorkoutReminders.length === 0 &&
          studyBlocks.length === 0 ? (
            <p className="p-5 text-sm text-[#5A625D] dark:text-[#9EA7C7]">
              Turn on reminders when creating habits, routines, workouts, or study blocks to see
              them listed here.
            </p>
          ) : (
            <>
              {scheduledHabitReminders.map((h) => (
                <div key={h.id} className="px-5 py-3 flex items-center justify-between text-sm">
                  <span className="text-[#141916] dark:text-[#F4F5FF] truncate">{h.title}</span>
                  <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
                    Habit · {h.reminderTime}
                  </span>
                </div>
              ))}
              {scheduledRoutineReminders.map((r) => (
                <div key={r.id} className="px-5 py-3 flex items-center justify-between text-sm">
                  <span className="text-[#141916] dark:text-[#F4F5FF] truncate">{r.title}</span>
                  <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
                    Routine · {r.startTime}
                  </span>
                </div>
              ))}
              {scheduledWorkoutReminders.map((w) => (
                <div key={w.id} className="px-5 py-3 flex items-center justify-between text-sm">
                  <span className="text-[#141916] dark:text-[#F4F5FF] truncate">{w.title}</span>
                  <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
                    Workout · {w.scheduledTime}
                  </span>
                </div>
              ))}
              {studyBlocks.map((sb) => (
                <div key={sb.id} className="px-5 py-3 flex items-center justify-between text-sm">
                  <span className="text-[#141916] dark:text-[#F4F5FF] truncate">{sb.title}</span>
                  <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
                    Study · {sb.startTime}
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060D]/60 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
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
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Title
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.titleMax}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                placeholder="Drink a glass of water"
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Message (optional)
              </label>
              <input
                type="text"
                maxLength={LIMITS.messageMax}
                value={editing.message}
                onChange={(e) => setEditing({ ...editing, message: e.target.value })}
                placeholder="Take 2 minutes to reset"
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Time
              </label>
              <input
                type="time"
                value={editing.time}
                onChange={(e) => setEditing({ ...editing, time: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-2">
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
            <div className="flex justify-end gap-3 pt-2 border-t border-[#E4E7E4] dark:border-[#242D47]">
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
