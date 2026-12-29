import {
  CalendarEventItem,
  Habit,
  ImportedCalendarEvent,
  PrepTask,
  ReminderRule,
  Routine,
  StudyBlock,
  WorkoutRoutine,
} from '../types';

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
  events?: CalendarEventItem[];
  studyBlocks?: StudyBlock[];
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

  for (const sb of params.studyBlocks || []) {
    blocks.push(
      buildVEventBlock({
        uid: `study-${sb.id}`,
        summary: `Study: ${sb.title}`,
        description: sb.subject
          ? `${sb.subject} · ${sb.durationMinutes} min focus session`
          : `Habitly study block · ${sb.durationMinutes} min`,
        startTime: sb.startTime || '16:00',
        durationMinutes: sb.durationMinutes || 45,
        daysOfWeek: sb.daysOfWeek,
        alarmMinutes: 10,
      })
    );
  }

  for (const ev of params.events || []) {
    const [y, mo, d] = ev.date.split('-').map((n) => Number(n) || 0);
    if (!y || !mo || !d) continue;
    const catLabel = ev.category === 'home' ? 'Home' : 'School';
    const lines = [
      'BEGIN:VEVENT',
      `UID:event-${ev.id}@habitly.app`,
      `DTSTAMP:${formatIcsUtcStamp(new Date())}`,
    ];
    if (ev.allDay || !ev.time) {
      const dateCompact = `${String(y).padStart(4, '0')}${String(mo).padStart(2, '0')}${String(d).padStart(2, '0')}`;
      lines.push(`DTSTART;VALUE=DATE:${dateCompact}`);
      lines.push(`DTEND;VALUE=DATE:${dateCompact}`);
    } else {
      const [sh, sm] = ev.time.split(':').map((n) => Number(n) || 0);
      const start = new Date(y, mo - 1, d, sh, sm, 0, 0);
      let end = new Date(start.getTime() + 60 * 60_000);
      if (ev.endTime) {
        const [eh, em] = ev.endTime.split(':').map((n) => Number(n) || 0);
        const candidateEnd = new Date(y, mo - 1, d, eh, em, 0, 0);
        if (candidateEnd > start) end = candidateEnd;
      }
      lines.push(`DTSTART:${formatIcsLocalDateTime(start)}`);
      lines.push(`DTEND:${formatIcsLocalDateTime(end)}`);
    }
    lines.push(
      `SUMMARY:${escapeIcsText(ev.title)}`,
      `CATEGORIES:${catLabel}`,
      `DESCRIPTION:${escapeIcsText(ev.notes || `${catLabel} event`)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:-PT15M',
      `DESCRIPTION:${escapeIcsText(ev.title)}`,
      'END:VALARM',
      'END:VEVENT'
    );
    blocks.push(lines.join('\r\n'));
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

function buildVTodoBlock(params: {
  uid: string;
  summary: string;
  description: string;
  dueDateTime: Date;
  daysOfWeek?: number[];
  category?: string;
  priority?: number;
}): string {
  const lines = [
    'BEGIN:VTODO',
    `UID:${params.uid}@habitly.app`,
    `DTSTAMP:${formatIcsUtcStamp(new Date())}`,
    `DUE:${formatIcsLocalDateTime(params.dueDateTime)}`,
    `SUMMARY:${escapeIcsText(params.summary)}`,
    `DESCRIPTION:${escapeIcsText(params.description)}`,
    `PRIORITY:${params.priority ?? 5}`,
    'STATUS:NEEDS-ACTION',
  ];

  if (params.category) {
    lines.push(`CATEGORIES:${escapeIcsText(params.category)}`);
  }

  if (params.daysOfWeek && params.daysOfWeek.length > 0 && params.daysOfWeek.length < 7) {
    const byDay = [...new Set(params.daysOfWeek)]
      .filter((d) => d >= 0 && d <= 6)
      .sort()
      .map((d) => ICS_DAYS[d]);
    if (byDay.length > 0) {
      lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${byDay.join(',')}`);
    }
  } else if (params.daysOfWeek && params.daysOfWeek.length === 7) {
    lines.push('RRULE:FREQ=DAILY');
  }

  lines.push(
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:PT0M',
    `DESCRIPTION:${escapeIcsText(params.summary)}`,
    'END:VALARM',
    'END:VTODO'
  );
  return lines.join('\r\n');
}

export function generateAppleRemindersIcs(params: {
  reminders: ReminderRule[];
  habits: Habit[];
  routines: Routine[];
  workouts: WorkoutRoutine[];
  studyBlocks?: StudyBlock[];
  events?: CalendarEventItem[];
}): string {
  const blocks: string[] = [];

  for (const r of params.reminders.filter((x) => x.enabled)) {
    blocks.push(
      buildVTodoBlock({
        uid: `reminder-${r.id}`,
        summary: r.title,
        description: r.message || 'Habitly custom reminder',
        dueDateTime: nextOccurrence(r.time || '09:00', r.daysOfWeek),
        daysOfWeek: r.daysOfWeek.length > 0 ? r.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
        category: 'Habitly',
        priority: 3,
      })
    );
  }

  for (const h of params.habits.filter((x) => !x.archived && x.reminderEnabled && x.reminderTime)) {
    blocks.push(
      buildVTodoBlock({
        uid: `habit-rem-${h.id}`,
        summary: h.title,
        description: h.description || `Habitly habit · +${h.pointsReward} pts`,
        dueDateTime: nextOccurrence(h.reminderTime || '08:00', h.frequencyDays),
        daysOfWeek: h.frequencyDays.length > 0 ? h.frequencyDays : [0, 1, 2, 3, 4, 5, 6],
        category: 'Habits',
        priority: 5,
      })
    );
  }

  for (const rt of params.routines.filter((x) => x.reminderEnabled && x.startTime)) {
    blocks.push(
      buildVTodoBlock({
        uid: `routine-rem-${rt.id}`,
        summary: `${rt.title} routine`,
        description: rt.description || `Habitly ${rt.timeOfDay} routine`,
        dueDateTime: nextOccurrence(rt.startTime || '07:00', rt.daysOfWeek),
        daysOfWeek: rt.daysOfWeek.length > 0 ? rt.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
        category: 'Routines',
        priority: 5,
      })
    );
  }

  for (const w of params.workouts.filter((x) => x.reminderEnabled && x.scheduledTime)) {
    blocks.push(
      buildVTodoBlock({
        uid: `workout-rem-${w.id}`,
        summary: `Workout: ${w.title}`,
        description: w.description || `${w.durationMinutes} min workout`,
        dueDateTime: nextOccurrence(w.scheduledTime || '07:30', w.scheduledDays),
        daysOfWeek: w.scheduledDays.length > 0 ? w.scheduledDays : [0, 1, 2, 3, 4, 5, 6],
        category: 'Workouts',
        priority: 5,
      })
    );
  }

  for (const sb of params.studyBlocks || []) {
    blocks.push(
      buildVTodoBlock({
        uid: `study-rem-${sb.id}`,
        summary: `Study: ${sb.title}`,
        description: sb.subject
          ? `${sb.subject} · ${sb.durationMinutes} min`
          : `Study block · ${sb.durationMinutes} min`,
        dueDateTime: nextOccurrence(sb.startTime || '16:00', sb.daysOfWeek),
        daysOfWeek: sb.daysOfWeek.length > 0 ? sb.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
        category: 'Study',
        priority: 4,
      })
    );
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  for (const ev of (params.events || []).filter((e) => e.date >= todayStr)) {
    const [y, mo, d] = ev.date.split('-').map((n) => Number(n) || 0);
    if (!y || !mo || !d) continue;
    const [hh, mm] = (ev.allDay || !ev.time ? '09:00' : ev.time).split(':').map((n) => Number(n) || 0);
    const catLabel = ev.category === 'home' ? 'Home' : 'School';
    blocks.push(
      buildVTodoBlock({
        uid: `event-rem-${ev.id}`,
        summary: ev.title,
        description: ev.notes || `${catLabel} reminder`,
        dueDateTime: new Date(y, mo - 1, d, hh, mm, 0, 0),
        category: catLabel,
        priority: ev.category === 'school' ? 1 : 5,
      })
    );
  }

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Habitly//Apple Reminders Export//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Habitly Reminders',
    'X-WR-TIMEZONE:' + (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'),
    ...blocks,
    'END:VCALENDAR',
  ].join('\r\n');
}

function parseRruleDays(rrule?: string): number[] {
  if (!rrule) return [0, 1, 2, 3, 4, 5, 6];
  const upper = rrule.toUpperCase();
  if (upper.includes('FREQ=DAILY')) return [0, 1, 2, 3, 4, 5, 6];
  const match = /BYDAY=([A-Z,]+)/.exec(upper);
  if (!match) return [0, 1, 2, 3, 4, 5, 6];
  const dayMap: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
  const parsed = match[1]
    .split(',')
    .map((code) => dayMap[code.slice(-2)])
    .filter((d) => typeof d === 'number');
  return parsed.length > 0 ? [...new Set(parsed)].sort() : [0, 1, 2, 3, 4, 5, 6];
}

export function parseAppleRemindersIcsFile(
  rawText: string,
  ownerId: string
): Omit<ReminderRule, 'id'>[] {
  const unfolded = rawText.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const parsedReminders: Omit<ReminderRule, 'id'>[] = [];
  let inTodo = false;
  let current: Record<string, string> = {};

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === 'BEGIN:VTODO') {
      inTodo = true;
      current = {};
      continue;
    }
    if (trimmed === 'END:VTODO') {
      inTodo = false;
      if (current.SUMMARY) {
        const rawTime = current.DUE || current.DTSTART || '';
        const parsedTime = rawTime ? parseIcsDateValue(rawTime) : null;
        let hhmm = '09:00';
        if (parsedTime && !parsedTime.allDay && parsedTime.iso.includes('T')) {
          const d = new Date(parsedTime.iso);
          if (!Number.isNaN(d.getTime())) {
            hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
          } else {
            hhmm = parsedTime.iso.slice(11, 16) || '09:00';
          }
        }
        const status = (current.STATUS || '').toUpperCase();
        parsedReminders.push({
          ownerId,
          title: unescapeIcsText(current.SUMMARY).slice(0, 120),
          message: unescapeIcsText(current.DESCRIPTION || 'Imported from Apple Reminders').slice(0, 280),
          time: /^\d{2}:\d{2}$/.test(hhmm) ? hhmm : '09:00',
          daysOfWeek: parseRruleDays(current.RRULE),
          sourceType: 'custom',
          sourceId: (current.UID || '').slice(0, 120),
          enabled: status !== 'COMPLETED',
        });
      }
      current = {};
      continue;
    }
    if (!inTodo) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).toUpperCase().split(';')[0];
    const val = line.slice(colonIdx + 1);
    if (
      key === 'SUMMARY' ||
      key === 'DESCRIPTION' ||
      key === 'DUE' ||
      key === 'DTSTART' ||
      key === 'RRULE' ||
      key === 'STATUS' ||
      key === 'UID'
    ) {
      current[key] = val;
    }
  }

  return parsedReminders.slice(0, 100);
}

