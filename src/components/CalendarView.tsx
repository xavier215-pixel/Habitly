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
  Edit3,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CalendarEventItem,
  EVENT_CATEGORIES,
  EventCategory,
  GoogleCalendarEvent,
  GoogleCalendarListItem,
  Habit,
  HabitLog,
  ImportedCalendarEvent,
  LIMITS,
  Routine,
  WorkoutRoutine,
} from '../types';
import { dateKey, isHabitScheduledOnDate } from '../lib/streaks';
import { makeId } from '../lib/dataService';
import { ConfirmDialog } from './ConfirmDialog';

interface CalendarViewProps {
  userId: string;
  habits: Habit[];
  habitLogs: HabitLog[];
  routines: Routine[];
  workouts: WorkoutRoutine[];
  events: CalendarEventItem[];
  googleToken: string | null;
  googleCalendars: GoogleCalendarListItem[];
  selectedGoogleCalendarId: string;
  googleEvents: GoogleCalendarEvent[];
  googleLoading: boolean;
  googleError: string | null;
  appleEvents: ImportedCalendarEvent[];
  onSaveEvent: (event: CalendarEventItem) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onReconnectGoogle: () => void;
  onSelectGoogleCalendar: (calendarId: string) => void;
  onRefreshGoogleEvents: (monthDate: Date) => void;
  onSyncAllToGoogle: () => void;
  onDeleteGoogleEvent: (event: GoogleCalendarEvent) => void;
  onExportAppleIcs: () => void;
  onImportAppleIcs: (file: File) => Promise<void>;
  onClearAppleEvents: () => Promise<void>;
}

const formatDisplayDate = (dateStr: string) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return format(new Date(y, m - 1, d), 'EEE, MMM d');
};

export const CalendarView: React.FC<CalendarViewProps> = ({
  userId,
  habits,
  habitLogs,
  routines,
  workouts,
  events,
  googleToken,
  googleCalendars,
  selectedGoogleCalendarId,
  googleEvents,
  googleLoading,
  googleError,
  appleEvents,
  onSaveEvent,
  onDeleteEvent,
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
    events: true,
    habits: true,
    google: true,
    apple: true,
  });
  const [eventFilter, setEventFilter] = useState<EventCategory | 'all'>('all');
  const [editingEvent, setEditingEvent] = useState<CalendarEventItem | null>(null);
  const [isNewEvent, setIsNewEvent] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState<CalendarEventItem | null>(null);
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

  const customEventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of events) {
      if (!map.has(ev.date)) map.set(ev.date, []);
      map.get(ev.date)!.push(ev);
    }
    for (const [, list] of map) {
      list.sort((a, b) => (a.allDay ? '00:00' : a.time).localeCompare(b.allDay ? '00:00' : b.time));
    }
    return map;
  }, [events]);

  const todayStr = dateKey(new Date());
  const upcomingEvents = useMemo(
    () =>
      events
        .filter((ev) => ev.date >= todayStr)
        .filter((ev) => eventFilter === 'all' || ev.category === eventFilter)
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            (a.allDay ? '00:00' : a.time).localeCompare(b.allDay ? '00:00' : b.time)
        ),
    [events, todayStr, eventFilter]
  );

  const selectedKey = dateKey(selectedDay);
  const selectedDow = selectedDay.getDay();

  const dayCustomEvents = customEventsByDate.get(selectedKey) || [];
  const dayHabits = activeHabits.filter((h) => isHabitScheduledOnDate(h, selectedDay));
  const dayRoutines = routines.filter(
    (r) => r.daysOfWeek.length === 0 || r.daysOfWeek.includes(selectedDow)
  );
  const dayWorkouts = workouts.filter(
    (w) => w.scheduledDays.length === 0 || w.scheduledDays.includes(selectedDow)
  );
  const dayGoogle = googleEventsByDate.get(selectedKey) || [];
  const dayApple = appleEventsByDate.get(selectedKey) || [];

  const openNewEvent = (dateStr?: string) => {
    setIsNewEvent(true);
    setEditingEvent({
      id: makeId('event'),
      ownerId: userId,
      title: '',
      date: dateStr || selectedKey,
      time: '09:00',
      endTime: '',
      allDay: false,
      category: 'school',
      notes: '',
    });
  };

  const openEditEvent = (ev: CalendarEventItem) => {
    setIsNewEvent(false);
    setEditingEvent({ ...ev });
  };

  const handleSubmitEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent || !editingEvent.title.trim()) return;
    setSavingEvent(true);
    try {
      await onSaveEvent(editingEvent);
      const [y, m, d] = editingEvent.date.split('-').map(Number);
      if (y && m && d) {
        const targetDate = new Date(y, m - 1, d);
        setSelectedDay(targetDate);
        if (!isSameMonth(targetDate, currentMonth)) {
          handleMonthChange(targetDate);
        }
      }
      setEditingEvent(null);
    } finally {
      setSavingEvent(false);
    }
  };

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
      <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Google Calendar */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">
                Google Calendar
              </h3>
              <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">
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
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7] hover:text-[#141916] dark:hover:text-[#F4F5FF]"
                >
                  <RefreshCw className={`w-4 h-4 ${googleLoading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={onSyncAllToGoogle}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  Sync schedule
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onReconnectGoogle}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] whitespace-nowrap"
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
              className="w-full min-h-[40px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-xs text-[#141916] dark:text-[#F4F5FF]"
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
        <div className="space-y-3 lg:border-l lg:border-[#ECEFEC] lg:dark:border-[#1B2236] lg:pl-6">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h3 className="text-sm font-semibold text-[#141916] dark:text-[#F4F5FF]">
                Apple Calendar (.ics)
              </h3>
              <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                Export habits, routines, workouts, study blocks, meal prep &amp; School/Home events,
                or import any Apple .ics calendar or reminders file ({appleEvents.length} imported).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportAppleIcs}
              className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF] hover:bg-[#F2F4F2] dark:hover:bg-[#1B2236] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export to Apple Calendar
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF] hover:bg-[#F2F4F2] dark:hover:bg-[#1B2236] inline-flex items-center gap-1.5 whitespace-nowrap"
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
        <div className="xl:col-span-8 rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] overflow-hidden">
          <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E7E4] dark:border-[#242D47]">
            <div className="flex items-center gap-3">
              <h2 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                {format(currentMonth, 'MMMM yyyy')}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleMonthChange(subMonths(currentMonth, 1))}
                  aria-label="Previous month"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#E4E7E4] dark:border-[#242D47] text-[#5A625D] dark:text-[#9EA7C7]"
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
                  className="min-h-[36px] px-3 text-xs font-medium rounded-lg border border-[#E4E7E4] dark:border-[#242D47] text-[#141916] dark:text-[#F4F5FF]"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => handleMonthChange(addMonths(currentMonth, 1))}
                  aria-label="Next month"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#E4E7E4] dark:border-[#242D47] text-[#5A625D] dark:text-[#9EA7C7]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Source toggles + add event */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-black/[0.05] dark:bg-[#1B2236]/75 backdrop-blur-md">
                {(
                  [
                    { key: 'events', label: 'Events' },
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
                        ? 'bg-white dark:bg-[#252E47] text-[#141916] dark:text-[#F4F5FF] shadow-xs'
                        : 'text-[#6B746E] dark:text-[#6D7799]'
                    }`}
                  >
                    {src.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => openNewEvent(selectedKey)}
                className="min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] hover:opacity-90 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add event
              </button>
            </div>
          </div>

          {/* Color legend for School & Home events */}
          <div className="px-5 py-2 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center gap-5 text-xs text-[#5A625D] dark:text-[#9EA7C7]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] dark:bg-[#F87171]" />
              School
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] dark:bg-[#60A5FA]" />
              Home
            </span>
          </div>

          <div className="grid grid-cols-7 border-b border-[#E4E7E4] dark:border-[#242D47] text-center text-[11px] font-medium text-[#5A625D] dark:text-[#9EA7C7]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-2.5">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-black/[0.06] dark:divide-white/[0.07]">
            {monthDays.map((day) => {
              const dk = dateKey(day);
              const inMonth = isSameMonth(day, currentMonth);
              const isSelected = isSameDay(day, selectedDay);
              const isToday = isSameDay(day, new Date());

              const dayEvs = showSources.events ? customEventsByDate.get(dk) || [] : [];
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
                  className={`min-h-[88px] sm:min-h-[104px] p-1.5 sm:p-2 text-left flex flex-col justify-between transition-colors min-w-0 ${
                    isSelected
                      ? 'bg-[#ECF3F0] dark:bg-[#1E1736]'
                      : 'hover:bg-[#FAFBF9] dark:hover:bg-[#1B2236]'
                  } ${!inMonth ? 'opacity-40' : ''}`}
                >
                  <span
                    className={`font-mono text-xs tabular-nums inline-flex items-center justify-center w-6 h-6 rounded-full ${
                      isToday
                        ? 'bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] font-semibold'
                        : 'text-[#141916] dark:text-[#F4F5FF]'
                    }`}
                  >
                    {format(day, 'd')}
                  </span>

                  <div className="space-y-0.5 mt-1 text-[10px] leading-tight w-full min-w-0">
                    {dayEvs.slice(0, 2).map((ev) => {
                      const isSchool = ev.category === 'school';
                      return (
                        <div
                          key={ev.id}
                          className={`flex items-center gap-1 min-w-0 font-medium ${
                            isSchool
                              ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                              : 'text-[#1D4ED8] dark:text-[#93C5FD]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              isSchool
                                ? 'bg-[#DC2626] dark:bg-[#F87171]'
                                : 'bg-[#2563EB] dark:bg-[#60A5FA]'
                            }`}
                          />
                          <span className="truncate">{ev.title}</span>
                        </div>
                      );
                    })}
                    {dayEvs.length > 2 && (
                      <div className="text-[#5A625D] dark:text-[#9EA7C7] font-mono tabular-nums truncate">
                        +{dayEvs.length - 2} more
                      </div>
                    )}
                    {hScheduled.length > 0 && (
                      <div className="text-[#1F5E45] dark:text-[#9B6CFF] font-mono tabular-nums truncate">
                        {hDone}/{hScheduled.length} hab
                      </div>
                    )}
                    {gCount > 0 && (
                      <div className="text-[#1D4ED8] dark:text-[#93C5FD] font-mono tabular-nums truncate">
                        {gCount} gcal
                      </div>
                    )}
                    {aCount > 0 && (
                      <div className="text-[#4F46E5] dark:text-[#C4A7FF] font-mono tabular-nums truncate">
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
        <div className="xl:col-span-4 rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 space-y-5 h-fit">
          <div className="border-b border-black/[0.06] dark:border-white/[0.08] pb-3 flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
                {format(selectedDay, 'EEEE, MMM d')}
              </h3>
              <p className="mt-0.5 text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                <span className="font-mono tabular-nums">
                  {dayCustomEvents.length + dayGoogle.length + dayApple.length}
                </span>{' '}
                events · <span className="font-mono tabular-nums">{dayHabits.length}</span> habits ·{' '}
                <span className="font-mono tabular-nums">{dayWorkouts.length}</span> workouts
              </p>
            </div>
            <button
              type="button"
              onClick={() => openNewEvent(selectedKey)}
              className="min-h-[34px] px-2.5 text-xs font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF] hover:bg-[#F2F4F2] dark:hover:bg-[#1B2236] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Event
            </button>
          </div>

          {showSources.events && dayCustomEvents.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7]">
                Planned events
              </p>
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {dayCustomEvents.map((ev) => {
                  const isSchool = ev.category === 'school';
                  return (
                    <div key={ev.id} className="py-2.5 flex items-start justify-between gap-2">
                      <div className="min-w-0 flex items-start gap-2.5">
                        <span
                          className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${
                            isSchool
                              ? 'bg-[#DC2626] dark:bg-[#F87171]'
                              : 'bg-[#2563EB] dark:bg-[#60A5FA]'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#141916] dark:text-[#F4F5FF] truncate">
                            {ev.title}
                          </p>
                          <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                            <span
                              className={`font-medium ${
                                isSchool
                                  ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                                  : 'text-[#1D4ED8] dark:text-[#93C5FD]'
                              }`}
                            >
                              {isSchool ? 'School' : 'Home'}
                            </span>{' '}
                            ·{' '}
                            <span className="font-mono tabular-nums">
                              {ev.allDay
                                ? 'All day'
                                : ev.endTime
                                  ? `${ev.time} – ${ev.endTime}`
                                  : ev.time}
                            </span>
                          </p>
                          {ev.notes && (
                            <p className="mt-0.5 text-xs text-[#6B746E] dark:text-[#6D7799]">
                              {ev.notes}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditEvent(ev)}
                          aria-label={`Edit ${ev.title}`}
                          className="p-1.5 rounded text-[#5A625D] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteEvent(ev)}
                          aria-label={`Delete ${ev.title}`}
                          className="p-1.5 rounded text-[#5A625D] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {showSources.google && dayGoogle.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#1D4ED8] dark:text-[#93C5FD]">
                Google Calendar
              </p>
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {dayGoogle.map((ev) => (
                  <div key={ev.id} className="py-2 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#141916] dark:text-[#F4F5FF] truncate">
                        {ev.summary || '(Untitled event)'}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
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
              <p className="text-xs font-medium text-[#4F46E5] dark:text-[#C4A7FF]">
                Apple Calendar (.ics)
              </p>
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {dayApple.map((ev) => (
                  <div key={ev.id} className="py-2">
                    <p className="text-sm font-medium text-[#141916] dark:text-[#F4F5FF] truncate">
                      {ev.title}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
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
              <p className="text-xs font-medium text-[#1F5E45] dark:text-[#9B6CFF]">
                Habitly schedule
              </p>
              <div className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
                {dayRoutines.map((r) => (
                  <div key={r.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-[#141916] dark:text-[#F4F5FF]">
                      {r.title}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
                      {r.startTime}
                    </span>
                  </div>
                ))}
                {dayWorkouts.map((w) => (
                  <div key={w.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-[#141916] dark:text-[#F4F5FF]">
                      Workout: {w.title}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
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
                            ? 'line-through text-[#7B847E] dark:text-[#6D7799]'
                            : 'text-[#141916] dark:text-[#F4F5FF]'
                        }`}
                      >
                        {h.title}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
                        {done ? 'Done' : h.reminderTime || 'Anytime'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {dayCustomEvents.length === 0 &&
            dayHabits.length === 0 &&
            dayWorkouts.length === 0 &&
            dayRoutines.length === 0 &&
            dayGoogle.length === 0 &&
            dayApple.length === 0 && (
              <p className="text-sm text-[#5A625D] dark:text-[#9EA7C7]">
                Nothing scheduled on this day yet.
              </p>
            )}
        </div>
      </div>

      {/* Upcoming Future Events List */}
      <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
              Upcoming events
            </h3>
            <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7] mt-0.5">
              Future dates color-coded red for School and blue for Home.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-black/[0.05] dark:bg-[#1B2236]/75 backdrop-blur-md">
              {(
                [
                  { value: 'all', label: 'All' },
                  { value: 'school', label: 'School' },
                  { value: 'home', label: 'Home' },
                ] as const
              ).map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setEventFilter(f.value)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    eventFilter === f.value
                      ? 'bg-white dark:bg-[#252E47] text-[#141916] dark:text-[#F4F5FF] shadow-xs'
                      : 'text-[#5A625D] dark:text-[#9EA7C7]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => openNewEvent(selectedKey)}
              className="min-h-[36px] px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add event
            </button>
          </div>
        </div>

        {upcomingEvents.length === 0 ? (
          <p className="text-sm text-[#5A625D] dark:text-[#9EA7C7] py-4 text-center border-t border-black/[0.06] dark:border-white/[0.08]">
            No upcoming {eventFilter === 'all' ? '' : `${eventFilter} `}events scheduled yet.
          </p>
        ) : (
          <div className="border-t border-black/[0.06] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
            {upcomingEvents.map((ev) => {
              const isSchool = ev.category === 'school';
              return (
                <div
                  key={ev.id}
                  className="py-3 flex items-center justify-between gap-4 hover:bg-[#FAFBF9] dark:hover:bg-[#1B2236] -mx-2 px-2 rounded-lg transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      const [y, m, d] = ev.date.split('-').map(Number);
                      if (y && m && d) {
                        const target = new Date(y, m - 1, d);
                        setSelectedDay(target);
                        if (!isSameMonth(target, currentMonth)) handleMonthChange(target);
                      }
                    }}
                    className="flex items-start gap-3 text-left flex-1 min-w-0"
                  >
                    <span
                      className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${
                        isSchool
                          ? 'bg-[#DC2626] dark:bg-[#F87171]'
                          : 'bg-[#2563EB] dark:bg-[#60A5FA]'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#141916] dark:text-[#F4F5FF] truncate">
                        {ev.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                        <span
                          className={`font-medium ${
                            isSchool
                              ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                              : 'text-[#1D4ED8] dark:text-[#93C5FD]'
                          }`}
                        >
                          {isSchool ? 'School' : 'Home'}
                        </span>{' '}
                        ·{' '}
                        <span className="font-mono tabular-nums">{formatDisplayDate(ev.date)}</span>{' '}
                        ·{' '}
                        <span className="font-mono tabular-nums">
                          {ev.allDay
                            ? 'All day'
                            : ev.endTime
                              ? `${ev.time} – ${ev.endTime}`
                              : ev.time}
                        </span>
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditEvent(ev)}
                      aria-label={`Edit ${ev.title}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5A625D] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteEvent(ev)}
                      aria-label={`Delete ${ev.title}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5A625D] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Future Event Modal */}
      {editingEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060D]/60 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitEvent}
            className="w-full max-w-md rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                {isNewEvent ? 'Add future event' : 'Edit event'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingEvent(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-[#5A625D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Event title
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.titleMax}
                value={editingEvent.title}
                onChange={(e) => setEditingEvent({ ...editingEvent, title: e.target.value })}
                placeholder="Math exam, Family dinner..."
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Category color
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {EVENT_CATEGORIES.map((cat) => {
                  const active = editingEvent.category === cat.value;
                  const isSchool = cat.value === 'school';
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setEditingEvent({ ...editingEvent, category: cat.value })}
                      className={`min-h-[42px] px-3 rounded-lg border text-sm font-medium flex items-center justify-center gap-2 transition-colors ${
                        active
                          ? isSchool
                            ? 'bg-[#FEF2F2] dark:bg-[#2A1515] border-[#DC2626] dark:border-[#F87171] text-[#B91C1C] dark:text-[#FCA5A5]'
                            : 'bg-[#EFF6FF] dark:bg-[#132138] border-[#2563EB] dark:border-[#60A5FA] text-[#1D4ED8] dark:text-[#93C5FD]'
                          : 'border-[#D7DDD8] dark:border-[#2F3B5C] text-[#5A625D] dark:text-[#9EA7C7] hover:bg-[#F7F8F7] dark:hover:bg-[#1B2236]'
                      }`}
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          isSchool
                            ? 'bg-[#DC2626] dark:bg-[#F87171]'
                            : 'bg-[#2563EB] dark:bg-[#60A5FA]'
                        }`}
                      />
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Date
              </label>
              <input
                type="date"
                required
                value={editingEvent.date}
                onChange={(e) => setEditingEvent({ ...editingEvent, date: e.target.value })}
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#141916] dark:text-[#F4F5FF] cursor-pointer">
              <input
                type="checkbox"
                checked={editingEvent.allDay}
                onChange={(e) => setEditingEvent({ ...editingEvent, allDay: e.target.checked })}
                className="w-4 h-4 accent-[#1F5E45]"
              />
              All-day event
            </label>

            {!editingEvent.allDay && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                    Start time
                  </label>
                  <input
                    type="time"
                    value={editingEvent.time}
                    onChange={(e) => setEditingEvent({ ...editingEvent, time: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                    End time (optional)
                  </label>
                  <input
                    type="time"
                    value={editingEvent.endTime}
                    onChange={(e) => setEditingEvent({ ...editingEvent, endTime: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Notes (optional)
              </label>
              <input
                type="text"
                maxLength={LIMITS.descMax}
                value={editingEvent.notes}
                onChange={(e) => setEditingEvent({ ...editingEvent, notes: e.target.value })}
                placeholder="Room number, what to bring..."
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-[#E4E7E4] dark:border-[#242D47]">
              <button
                type="button"
                onClick={() => setEditingEvent(null)}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEvent}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14]"
              >
                {savingEvent ? 'Saving...' : isNewEvent ? 'Add event' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteEvent)}
        title="Delete event?"
        description={
          confirmDeleteEvent
            ? `Remove "${confirmDeleteEvent.title}" from your calendar?`
            : ''
        }
        confirmLabel="Delete event"
        destructive
        onCancel={() => setConfirmDeleteEvent(null)}
        onConfirm={async () => {
          if (!confirmDeleteEvent) return;
          const id = confirmDeleteEvent.id;
          setConfirmDeleteEvent(null);
          await onDeleteEvent(id);
        }}
      />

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
