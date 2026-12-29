import { GoogleCalendarEvent, GoogleCalendarListItem } from '../types';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';

export class CalendarAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'CalendarAuthError';
    this.status = status;
  }
}

async function calendarFetch<T>(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (res.status === 401 || res.status === 403) {
    throw new CalendarAuthError(
      'Google Calendar authorization expired or permission was not granted.',
      res.status
    );
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Calendar request failed (${res.status}): ${errText || res.statusText}`);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export async function listGoogleCalendars(
  accessToken: string
): Promise<GoogleCalendarListItem[]> {
  const data = await calendarFetch<{ items?: GoogleCalendarListItem[] }>(
    `${CALENDAR_API_BASE}/users/me/calendarList?minAccessRole=reader`,
    accessToken
  );
  return data.items || [];
}

export async function listGoogleEvents(
  accessToken: string,
  calendarId: string,
  timeMinIso: string,
  timeMaxIso: string
): Promise<GoogleCalendarEvent[]> {
  const params = new URLSearchParams({
    timeMin: timeMinIso,
    timeMax: timeMaxIso,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '150',
  });
  const data = await calendarFetch<{ items?: GoogleCalendarEvent[] }>(
    `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
    accessToken
  );
  return data.items || [];
}

const ICS_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

export interface SyncEventPayload {
  summary: string;
  description: string;
  startTime: string; // HH:mm
  durationMinutes: number;
  daysOfWeek: number[]; // 0..6
  reminderMinutes?: number;
  existingEventId?: string;
}

function buildNextDateForTime(hhmm: string, daysOfWeek: number[]): Date {
  const [h, m] = hhmm.split(':').map((n) => Number(n) || 0);
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);

  if (daysOfWeek.length === 0) return base;

  for (let offset = 0; offset < 7; offset++) {
    const candidate = new Date(base);
    candidate.setDate(base.getDate() + offset);
    if (daysOfWeek.includes(candidate.getDay())) {
      return candidate;
    }
  }
  return base;
}

export async function upsertGoogleRecurringEvent(
  accessToken: string,
  calendarId: string,
  payload: SyncEventPayload
): Promise<GoogleCalendarEvent> {
  const startDate = buildNextDateForTime(payload.startTime || '08:00', payload.daysOfWeek);
  const endDate = new Date(startDate.getTime() + payload.durationMinutes * 60_000);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const byDay =
    payload.daysOfWeek.length > 0
      ? payload.daysOfWeek
          .filter((d) => d >= 0 && d <= 6)
          .sort()
          .map((d) => ICS_DAYS[d])
      : [...ICS_DAYS];

  const body = {
    summary: payload.summary,
    description: payload.description,
    start: { dateTime: startDate.toISOString(), timeZone },
    end: { dateTime: endDate.toISOString(), timeZone },
    recurrence: [`RRULE:FREQ=WEEKLY;BYDAY=${byDay.join(',')}`],
    reminders: {
      useDefault: false,
      overrides:
        payload.reminderMinutes !== undefined
          ? [{ method: 'popup', minutes: payload.reminderMinutes }]
          : [{ method: 'popup', minutes: 10 }],
    },
  };

  if (payload.existingEventId) {
    try {
      return await calendarFetch<GoogleCalendarEvent>(
        `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(
          payload.existingEventId
        )}`,
        accessToken,
        {
          method: 'PATCH',
          body: JSON.stringify(body),
        }
      );
    } catch (err) {
      // If event was deleted directly in Google Calendar, recreate it.
      if (err instanceof Error && err.message.includes('404')) {
        return calendarFetch<GoogleCalendarEvent>(
          `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events`,
          accessToken,
          {
            method: 'POST',
            body: JSON.stringify(body),
          }
        );
      }
      throw err;
    }
  }

  return calendarFetch<GoogleCalendarEvent>(
    `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export async function deleteGoogleEvent(
  accessToken: string,
  calendarId: string,
  eventId: string
): Promise<void> {
  await calendarFetch<void>(
    `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(
      eventId
    )}`,
    accessToken,
    { method: 'DELETE' }
  );
}
