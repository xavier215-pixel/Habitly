import { Habit, ImportedCalendarEvent, PrepTask, Routine, WorkoutRoutine } from '../types';

const ICS_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

function formatIcsLocalDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `T${pad(date.getHours())}${pad(date.getMinutes())}00`
  );
}

function formatIcsUtcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function nextOccurrence(hhmm: string, daysOfWeek: number[]): Date {
  const [h, m] = (hhmm || '08:00').split(':').map((n) => Number(n) || 0);
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
  if (daysOfWeek.length === 0) return base;
  for (let i = 0; i < 7; i++) {
    const candidate = new Date(base);
    candidate.setDate(base.getDate() + i);
    if (daysOfWeek.includes(candidate.getDay())) return candidate;
  }
  return base;
}

function buildVEventBlock(params: {
  uid: string;
  summary: string;
  description: string;
  startTime: string;
  durationMinutes: number;
  daysOfWeek: number[];
  alarmMinutes?: number;
}): string {
  const start = nextOccurrence(params.startTime, params.daysOfWeek);
  const end = new Date(start.getTime() + Math.max(5, params.durationMinutes) * 60_000);
  const byDay =
    params.daysOfWeek.length > 0
      ? [...new Set(params.daysOfWeek)]
          .filter((d) => d >= 0 && d <= 6)
          .sort()
          .map((d) => ICS_DAYS[d])
      : [...ICS_DAYS];

  const lines = [
    'BEGIN:VEVENT',
    `UID:${params.uid}@habitly.app`,
    `DTSTAMP:${formatIcsUtcStamp(new Date())}`,
    `DTSTART:${formatIcsLocalDateTime(start)}`,
    `DTEND:${formatIcsLocalDateTime(end)}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${byDay.join(',')}`,
    `SUMMARY:${escapeIcsText(params.summary)}`,
    `DESCRIPTION:${escapeIcsText(params.description)}`,
  ];

  if (params.alarmMinutes !== undefined && params.alarmMinutes >= 0) {
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `TRIGGER:-PT${params.alarmMinutes}M`,
      `DESCRIPTION:${escapeIcsText(params.summary)}`,
      'END:VALARM'
    );
  }

  lines.push('END:VEVENT');
  return lines.join('\r\n');
}

export function generateAppleCalendarIcs(params: {
  habits: Habit[];
  routines: Routine[];
  workouts: WorkoutRoutine[];
  prepTasks?: PrepTask[];
}): string {
  const blocks: string[] = [];

  for (const h of params.habits.filter((x) => !x.archived)) {
    blocks.push(
      buildVEventBlock({
        uid: `habit-${h.id}`,
        summary: h.title,
        description: h.description || `Habitly habit · ${h.pointsReward} points`,
        startTime: h.reminderTime || '08:00',
        durationMinutes: h.durationMinutes || 15,
        daysOfWeek: h.frequencyDays,
        alarmMinutes: h.reminderEnabled ? 5 : undefined,
      })
    );
  }

  for (const r of params.routines) {
    blocks.push(
      buildVEventBlock({
        uid: `routine-${r.id}`,
        summary: `${r.title} (${r.timeOfDay})`,
        description: r.description || `Habitly daily routine · +${r.bonusPoints} bonus pts`,
        startTime: r.startTime || '07:00',
        durationMinutes: 30,
        daysOfWeek: r.daysOfWeek,
        alarmMinutes: r.reminderEnabled ? 10 : undefined,
      })
    );
  }

  for (const w of params.workouts) {
    const exerciseSummary = w.exercises
      .slice(0, 12)
      .map((ex) => `${ex.name}: ${ex.sets}x${ex.reps}`)
      .join('\n');
    blocks.push(
      buildVEventBlock({
        uid: `workout-${w.id}`,
        summary: `Workout: ${w.title}`,
        description: [w.description, exerciseSummary].filter(Boolean).join('\n\n'),
        startTime: w.scheduledTime || '07:30',
        durationMinutes: w.durationMinutes || 45,
        daysOfWeek: w.scheduledDays,
        alarmMinutes: w.reminderEnabled ? 15 : undefined,
      })
    );
  }

  for (const t of params.prepTasks || []) {
    if (t.completed) continue;
    blocks.push(
      buildVEventBlock({
        uid: `prep-${t.id}`,
        summary: `Meal Prep: ${t.title}`,
        description: t.notes || `Habitly meal prep · +${t.pointsReward} pts`,
        startTime: t.scheduledTime || '15:00',
        durationMinutes: t.durationMinutes || 45,
        daysOfWeek: [t.scheduledDay],
        alarmMinutes: 15,
      })
    );
  }

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Habitly//Apple Calendar Export//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Habitly Schedule',
    'X-WR-TIMEZONE:' + (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'),
    ...blocks,
    'END:VCALENDAR',
  ].join('\r\n');
}

export function downloadIcsFile(icsContent: string, filename = 'habitly-schedule.ics'): void {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parseIcsDateValue(raw: string): { iso: string; allDay: boolean } {
  const cleaned = raw.trim();
  // All-day YYYYMMDD
  if (/^\d{8}$/.test(cleaned)) {
    const y = cleaned.slice(0, 4);
    const m = cleaned.slice(4, 6);
    const d = cleaned.slice(6, 8);
    return { iso: `${y}-${m}-${d}T00:00:00`, allDay: true };
  }
  // YYYYMMDDTHHmmss(Z)
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(cleaned);
  if (match) {
    const [, y, m, d, hh, mm, ss = '00', z] = match;
    return {
      iso: `${y}-${m}-${d}T${hh}:${mm}:${ss}${z ? 'Z' : ''}`,
      allDay: false,
    };
  }
  return { iso: cleaned.slice(0, 40), allDay: false };
}

export function parseAppleIcsFile(
  rawText: string,
  ownerId: string
): Omit<ImportedCalendarEvent, 'id'>[] {
  // Unfold folded lines (RFC 5545 line folding starts with space or tab)
  const unfolded = rawText.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const events: Omit<ImportedCalendarEvent, 'id'>[] = [];
  let inEvent = false;
  let current: Record<string, string> = {};

  for (const line of lines) {
    if (line.trim() === 'BEGIN:VEVENT') {
      inEvent = true;
      current = {};
      continue;
    }
    if (line.trim() === 'END:VEVENT') {
      inEvent = false;
      if (current.SUMMARY && current.DTSTART) {
        const start = parseIcsDateValue(current.DTSTART);
        const end = current.DTEND ? parseIcsDateValue(current.DTEND) : start;
        const uid = (current.UID || `apple-${events.length}-${start.iso}`).slice(0, 256);
        events.push({
          ownerId,
          externalUid: uid,
          title: unescapeIcsText(current.SUMMARY).slice(0, 200),
          description: unescapeIcsText(current.DESCRIPTION || '').slice(0, 600),
          location: unescapeIcsText(current.LOCATION || '').slice(0, 200),
          startIso: start.iso.slice(0, 40),
          endIso: end.iso.slice(0, 40),
          allDay: start.allDay,
          source: 'apple_ics',
        });
      }
      current = {};
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const rawKey = line.slice(0, colonIdx).toUpperCase();
    const key = rawKey.split(';')[0];
    const val = line.slice(colonIdx + 1);
    if (key === 'SUMMARY' || key === 'DESCRIPTION' || key === 'LOCATION' || key === 'UID' || key === 'DTSTART' || key === 'DTEND') {
      current[key] = val;
    }
  }

  return events.slice(0, 100);
}
