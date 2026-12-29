import React, { useMemo, useRef, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  GoogleCalendarEvent,
  GoogleCalendarListItem,
  Habit,
  HabitLog,
  ImportedCalendarEvent,
  Routine,
  WorkoutRoutine,
} from '../types';
import { dateKey, isHabitScheduledOnDate } from '../lib/streaks';
import { ConfirmDialog } from './ConfirmDialog';

interface CalendarViewProps {
  habits: Habit[];
  habitLogs: HabitLog[];
  routines: Routine[];
  workouts: WorkoutRoutine[];
  googleToken: string | null;
  googleCalendars: GoogleCalendarListItem[];
  selectedGoogleCalendarId: string;
  googleEvents: GoogleCalendarEvent[];
  googleLoading: boolean;
  googleError: string | null;
  appleEvents: ImportedCalendarEvent[];
  onReconnectGoogle: () => void;
  onSelectGoogleCalendar: (calendarId: string) => void;
  onRefreshGoogleEvents: (monthDate: Date) => void;
  onSyncAllToGoogle: () => void;
  onDeleteGoogleEvent: (event: GoogleCalendarEvent) => void;
  onExportAppleIcs: () => void;
  onImportAppleIcs: (file: File) => Promise<void>;
  onClearAppleEvents: () => Promise<void>;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  habits,
  habitLogs,
  routines,
  workouts,
  googleToken,
  googleCalendars,
  selectedGoogleCalendarId,
  googleEvents,
  googleLoading,
  googleError,
  appleEvents,
  onReconnectGoogle,
  onSelectGoogleCalendar,
  onRefreshGoogleEvents,
  onSyncAllToGoogle,
  onDeleteGoogleEvent,
  onExportAppleIcs,
  onImportAppleIcs,
  onClearAppleEvents,
}) => {
  const [currentMonth, setCurrentMonth] = useState<Date>(() => new Date());
  const [selectedDay, setSelectedDay] = useState<Date>(() => new Date());
  const [showSources, setShowSources] = useState({
    habits: true,
    google: true,
    apple: true,
  });
  const [confirmClearApple, setConfirmClearApple] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth));
    const end = endOfWeek(endOfMonth(currentMonth));
    return eachDayOfInterval({ start, end });
  }, [currentMonth]);

  const completedMap = useMemo(
    () => new Set(habitLogs.filter((l) => l.completed).map((l) => `${l.habitId}_${l.date}`)),
    [habitLogs]
  );

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);

  const googleEventsByDate = useMemo(() => {
    const map = new Map<string, GoogleCalendarEvent[]>();
    for (const ev of googleEvents) {
      const raw = ev.start.dateTime || ev.start.date || '';
      const key = raw.slice(0, 10);
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(ev);
    }
    return map;
  }, [googleEvents]);

  const appleEventsByDate = useMemo(() => {
    const map = new Map<string, ImportedCalendarEvent[]>();
    for (const ev of appleEvents) {
      const key = ev.startIso.slice(0, 10);
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(ev);
    }
    return map;
  }, [appleEvents]);

  const selectedKey = dateKey(selectedDay);
  const selectedDow = selectedDay.getDay();

  const dayHabits = activeHabits.filter((h) => isHabitScheduledOnDate(h, selectedDay));
  const dayRoutines = routines.filter(
    (r) => r.daysOfWeek.length === 0 || r.daysOfWeek.includes(selectedDow)
  );
  const dayWorkouts = workouts.filter(
    (w) => w.scheduledDays.length === 0 || w.scheduledDays.includes(selectedDow)
  );
  const dayGoogle = googleEventsByDate.get(selectedKey) || [];
  const dayApple = appleEventsByDate.get(selectedKey) || [];

  const handleMonthChange = (next: Date) => {
    setCurrentMonth(next);
    if (googleToken) {
      onRefreshGoogleEvents(next);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      await onImportAppleIcs(file);
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const formatEventTime = (iso?: string) => {
    if (!iso || iso.length <= 10) return 'All day';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(11, 16) || 'All day';
    return format(d, 'HH:mm');
  };

  return (
    <div className="space-y-6">
      {/* Sync Controls Strip */}
      <div className="rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Google Calendar */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#141916] dark:text-[#EEF2EF]">
                Google Calendar
              </h3>
              <p className="text-xs text-[#5A625D] dark:text-[#9EA8A2]">
                {googleToken
                  ? `Connected · ${googleEvents.length} events loaded`
                  : 'Optional: connect Google to view & sync live events'}
              </p>
            </div>
            {googleToken ? (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onRefreshGoogleEvents(currentMonth)}
                  disabled={googleLoading}
                  aria-label="Refresh Google Calendar events"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#D7DDD8] dark:border-[#323C37] text-[#5A625D] dark:text-[#9EA8A2] hover:text-[#141916] dark:hover:text-[#EEF2EF]"
                >
                  <RefreshCw className={`w-4 h-4 ${googleLoading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={onSyncAllToGoogle}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#3F9E78] text-white dark:text-[#0B120F] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  Sync schedule
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onReconnectGoogle}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#3F9E78] text-white dark:text-[#0B120F] whitespace-nowrap"
              >
                Connect Google
              </button>
            )}
          </div>

          {googleToken && googleCalendars.length > 0 && (
            <select
              value={selectedGoogleCalendarId}
              onChange={(e) => onSelectGoogleCalendar(e.target.value)}
              aria-label="Select Google Calendar"
              className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#0E1110] border border-[#D7DDD8] dark:border-[#323C37] text-xs text-[#141916] dark:text-[#EEF2EF]"
            >
              {googleCalendars.map((cal) => (
                <option key={cal.id} value={cal.id}>
                  {cal.summary} {cal.primary ? '(Primary)' : ''}
                </option>
              ))}
            </select>
          )}

          {googleError && (
            <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]">{googleError}</p>
          )}
        </div>

        {/* Apple Calendar (.ics) */}
        <div className="space-y-3 lg:border-l lg:border-[#ECEFEC] lg:dark:border-[#232A27] lg:pl-6">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h3 className="text-sm font-semibold text-[#141916] dark:text-[#EEF2EF]">
                Apple Calendar (.ics)
              </h3>
              <p className="text-xs text-[#5A625D] dark:text-[#9EA8A2]">
                Export recurring habits &amp; workouts to Apple Calendar or import an iCloud .ics
                export ({appleEvents.length} imported).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportAppleIcs}
              className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#323C37] text-[#141916] dark:text-[#EEF2EF] hover:bg-[#F2F4F2] dark:hover:bg-[#232A27] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export to Apple Calendar
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#323C37] text-[#141916] dark:text-[#EEF2EF] hover:bg-[#F2F4F2] dark:hover:bg-[#232A27] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {importing ? 'Importing...' : 'Import .ics file'}
            </button>
            {appleEvents.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearApple(true)}
                className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1515] whitespace-nowrap"
              >
                Clear imported
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept=".ics,text/calendar"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>
      </div>

      {/* Main Calendar + Day Agenda */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] overflow-hidden">
          <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E7E4] dark:border-[#262D29]">
            <div className="flex items-center gap-3">
              <h2 className="font-display text-lg font-semibold text-[#141916] dark:text-[#EEF2EF]">
                {format(currentMonth, 'MMMM yyyy')}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleMonthChange(subMonths(currentMonth, 1))}
                  aria-label="Previous month"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#E4E7E4] dark:border-[#262D29] text-[#5A625D] dark:text-[#9EA8A2]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    handleMonthChange(now);
                    setSelectedDay(now);
                  }}
                  className="min-h-[36px] px-3 text-xs font-medium rounded-lg border border-[#E4E7E4] dark:border-[#262D29] text-[#141916] dark:text-[#EEF2EF]"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => handleMonthChange(addMonths(currentMonth, 1))}
                  aria-label="Next month"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#E4E7E4] dark:border-[#262D29] text-[#5A625D] dark:text-[#9EA8A2]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Source toggles */}
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#ECEFEC] dark:bg-[#1A201D]">
              {(
                [
                  { key: 'habits', label: 'Habits' },
                  { key: 'google', label: 'Google' },
                  { key: 'apple', label: 'Apple' },
                ] as const
              ).map((src) => (
                <button
                  key={src.key}
                  type="button"
                  onClick={() =>
                    setShowSources((prev) => ({ ...prev, [src.key]: !prev[src.key] }))
                  }
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    showSources[src.key]
                      ? 'bg-white dark:bg-[#262E2A] text-[#141916] dark:text-[#EEF2EF] shadow-xs'
                      : 'text-[#6B746E] dark:text-[#6F7B75]'
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-[#E4E7E4] dark:border-[#262D29] text-center text-[11px] font-medium text-[#5A625D] dark:text-[#9EA8A2]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-2.5">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[#ECEFEC] dark:divide-[#232A27]">
            {monthDays.map((day) => {
              const dk = dateKey(day);
              const inMonth = isSameMonth(day, currentMonth);
              const isSelected = isSameDay(day, selectedDay);
              const isToday = isSameDay(day, new Date());

              const hScheduled = showSources.habits
                ? activeHabits.filter((h) => isHabitScheduledOnDate(h, day))
                : [];
              const hDone = hScheduled.filter((h) => completedMap.has(`${h.id}_${dk}`)).length;
              const gCount = showSources.google ? (googleEventsByDate.get(dk) || []).length : 0;
              const aCount = showSources.apple ? (appleEventsByDate.get(dk) || []).length : 0;

              return (
                <button
                  key={dk}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`min-h-[82px] sm:min-h-[96px] p-2 text-left flex flex-col justify-between transition-colors ${
                    isSelected
                      ? 'bg-[#ECF3F0] dark:bg-[#1A2B24]'
                      : 'hover:bg-[#FAFBF9] dark:hover:bg-[#1A201D]'
                  } ${!inMonth ? 'opacity-40' : ''}`}
                >
                  <span
                    className={`font-mono text-xs tabular-nums inline-flex items-center justify-center w-6 h-6 rounded-full ${
                      isToday
                        ? 'bg-[#1F5E45] dark:bg-[#3F9E78] text-white dark:text-[#0B120F] font-semibold'
                        : 'text-[#141916] dark:text-[#EEF2EF]'
                    }`}
                  >
                    {format(day, 'd')}
                  </span>

                  <div className="space-y-1 mt-1 text-[10px] leading-tight">
                    {hScheduled.length > 0 && (
                      <div className="text-[#1F5E45] dark:text-[#63C09A] font-mono tabular-nums truncate">
                        {hDone}/{hScheduled.length} hab
                      </div>
                    )}
                    {gCount > 0 && (
                      <div className="text-[#1D4ED8] dark:text-[#93C5FD] font-mono tabular-nums truncate">
                        {gCount} gcal
                      </div>
                    )}
                    {aCount > 0 && (
                      <div className="text-[#4F46E5] dark:text-[#A5B4FC] font-mono tabular-nums truncate">
                        {aCount} apple
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Agenda */}
        <div className="xl:col-span-4 rounded-xl bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] p-5 space-y-5 h-fit">
          <div className="border-b border-[#ECEFEC] dark:border-[#232A27] pb-3">
            <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#EEF2EF]">
              {format(selectedDay, 'EEEE, MMM d')}
            </h3>
            <p className="mt-0.5 text-xs text-[#5A625D] dark:text-[#9EA8A2]">
              <span className="font-mono tabular-nums">{dayHabits.length}</span> habits ·{' '}
              <span className="font-mono tabular-nums">{dayWorkouts.length}</span> workouts ·{' '}
              <span className="font-mono tabular-nums">{dayGoogle.length + dayApple.length}</span>{' '}
              calendar events
            </p>
          </div>

          {showSources.google && dayGoogle.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#1D4ED8] dark:text-[#93C5FD]">
                Google Calendar
              </p>
              <div className="divide-y divide-[#ECEFEC] dark:divide-[#232A27]">
                {dayGoogle.map((ev) => (
                  <div key={ev.id} className="py-2 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#141916] dark:text-[#EEF2EF] truncate">
                        {ev.summary || '(Untitled event)'}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-[#5A625D] dark:text-[#9EA8A2]">
                        {formatEventTime(ev.start.dateTime || ev.start.date)}
                        {ev.location ? ` · ${ev.location}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteGoogleEvent(ev)}
                      aria-label={`Delete ${ev.summary} from Google Calendar`}
                      className="p-1.5 rounded text-[#5A625D] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {showSources.apple && dayApple.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#4F46E5] dark:text-[#A5B4FC]">
                Apple Calendar (.ics)
              </p>
              <div className="divide-y divide-[#ECEFEC] dark:divide-[#232A27]">
                {dayApple.map((ev) => (
                  <div key={ev.id} className="py-2">
                    <p className="text-sm font-medium text-[#141916] dark:text-[#EEF2EF] truncate">
                      {ev.title}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-[#5A625D] dark:text-[#9EA8A2]">
                      {ev.allDay ? 'All day' : formatEventTime(ev.startIso)}
                      {ev.location ? ` · ${ev.location}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {showSources.habits && (dayRoutines.length > 0 || dayWorkouts.length > 0 || dayHabits.length > 0) && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#1F5E45] dark:text-[#63C09A]">
                Habitly schedule
              </p>
              <div className="divide-y divide-[#ECEFEC] dark:divide-[#232A27]">
                {dayRoutines.map((r) => (
                  <div key={r.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-[#141916] dark:text-[#EEF2EF]">
                      {r.title}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA8A2]">
                      {r.startTime}
                    </span>
                  </div>
                ))}
                {dayWorkouts.map((w) => (
                  <div key={w.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-[#141916] dark:text-[#EEF2EF]">
                      Workout: {w.title}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA8A2]">
                      {w.scheduledTime}
                    </span>
                  </div>
                ))}
                {dayHabits.map((h) => {
                  const done = completedMap.has(`${h.id}_${selectedKey}`);
                  return (
                    <div key={h.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                      <span
                        className={`truncate ${
                          done
                            ? 'line-through text-[#7B847E] dark:text-[#6E7872]'
                            : 'text-[#141916] dark:text-[#EEF2EF]'
                        }`}
                      >
                        {h.title}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA8A2]">
                        {done ? 'Done' : h.reminderTime || 'Anytime'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {dayHabits.length === 0 &&
            dayWorkouts.length === 0 &&
            dayRoutines.length === 0 &&
            dayGoogle.length === 0 &&
            dayApple.length === 0 && (
              <p className="text-sm text-[#5A625D] dark:text-[#9EA8A2]">
                Nothing scheduled on this day yet.
              </p>
            )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmClearApple}
        title="Clear imported Apple Calendar events?"
        description={`This removes all ${appleEvents.length} events imported from .ics files inside Habitly. Your original Apple Calendar is not modified.`}
        confirmLabel="Clear events"
        destructive
        onCancel={() => setConfirmClearApple(false)}
        onConfirm={async () => {
          setConfirmClearApple(false);
          await onClearAppleEvents();
        }}
      />
    </div>
  );
};
