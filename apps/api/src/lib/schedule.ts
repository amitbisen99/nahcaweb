// When an event or webinar starts and ends. Mirrors apps/web/src/lib/schedule.ts
// — keep the two in step.
//
// The day is stored as midnight UTC, times as text like "3:00 PM". Webinars
// also carry an end time and a timezone; events don't.

export const TIMEZONES = [
  { value: "America/New_York", label: "Eastern Time (ET)", short: "ET" },
  { value: "America/Chicago", label: "Central Time (CT)", short: "CT" },
  { value: "America/Denver", label: "Mountain Time (MT)", short: "MT" },
  { value: "America/Phoenix", label: "Arizona Time (MST)", short: "MST" },
  { value: "America/Los_Angeles", label: "Pacific Time (PT)", short: "PT" },
  { value: "America/Anchorage", label: "Alaska Time (AKT)", short: "AKT" },
  { value: "Pacific/Honolulu", label: "Hawaii Time (HST)", short: "HST" },
  { value: "America/Halifax", label: "Atlantic Time (AT)", short: "AT" },
  { value: "Europe/London", label: "United Kingdom Time (UK)", short: "UK" },
  { value: "Asia/Kolkata", label: "India Standard Time (IST)", short: "IST" },
];

// Used to decide when a day is over for anything without its own timezone.
const DEFAULT_TIMEZONE = "America/Los_Angeles";

export interface Schedule {
  date: string | Date | null;
  time?: string | null;
  endTime?: string | null;
  timezone?: string | null;
}

export function parseTime(value?: string | null): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value?.trim() ?? "");
  if (!match) return null;
  let hour = Number(match[1]) % 12;
  if (match[3].toUpperCase() === "PM") hour += 12;
  return { hour, minute: Number(match[2]) };
}

function wallClock(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
}

// The moment a clock in `timeZone` shows this date and time.
function zonedTime(date: string | Date, hour: number, minute: number, timeZone: string): number {
  const day = new Date(date);
  const wanted = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour, minute);
  const offset = (at: number) => wallClock(at, timeZone) - at;
  return wanted - offset(wanted - offset(wanted));
}

export function startsAt(s: Schedule): number | null {
  if (!s.date) return null;
  const time = parseTime(s.time);
  return zonedTime(s.date, time?.hour ?? 0, time?.minute ?? 0, s.timezone || DEFAULT_TIMEZONE);
}

// The end time where there is one, otherwise the end of that day.
export function endsAt(s: Schedule): number | null {
  if (!s.date) return null;
  const end = parseTime(s.endTime);
  return zonedTime(s.date, end?.hour ?? 24, end?.minute ?? 0, s.timezone || DEFAULT_TIMEZONE);
}

export function hasEnded(s: Schedule, now = Date.now()): boolean {
  const end = endsAt(s);
  return end !== null && end <= now;
}

// What the public lists show: dated and not over yet, soonest first.
export function upcomingOnly<T extends Schedule>(items: T[]): T[] {
  return items
    .filter((item) => item.date && !hasEnded(item))
    .sort((a, b) => (startsAt(a) as number) - (startsAt(b) as number));
}

// "3:00 PM – 4:00 PM ET", or just the start time when that's all there is.
export function timeLabel(s: Omit<Schedule, "date">, zone: "short" | "long" = "short"): string | null {
  if (!s.time) return null;
  const times = s.endTime ? `${s.time} – ${s.endTime}` : s.time;
  const timezone = TIMEZONES.find((t) => t.value === s.timezone);
  if (!timezone) return times;
  return zone === "long" ? `${times}, ${timezone.label}` : `${times} ${timezone.short}`;
}

// The calendar-file timestamps (UTC), for an entry whose timezone is known.
export function utcRange(s: Schedule): { start: number; end: number } | null {
  if (!s.date || !s.timezone || !parseTime(s.time)) return null;
  const start = startsAt(s) as number;
  const end = parseTime(s.endTime) ? (endsAt(s) as number) : start + 60 * 60 * 1000;
  return { start, end };
}

// Why an admin's date and times can't be saved, or null when they can.
// `previous` is the saved record when editing: an unchanged past date is left
// alone, so old entries can still be corrected.
export function scheduleProblem(kind: "event" | "webinar", next: Schedule, previous?: Schedule): string | null {
  if (kind === "webinar") {
    const start = parseTime(next.time);
    const end = parseTime(next.endTime);
    if (!next.date || !start || !end || !TIMEZONES.some((t) => t.value === next.timezone)) {
      return "Please choose a date, start time, end time and time zone.";
    }
    if (end.hour * 60 + end.minute <= start.hour * 60 + start.minute) {
      return "The end time must be later than the start time.";
    }
  }

  const day = (value: Schedule["date"] | undefined) => (value ? new Date(value).toISOString().slice(0, 10) : "");
  if (day(next.date) !== day(previous?.date) && hasEnded(next)) {
    return `The ${kind} date and time can't be in the past.`;
  }
  return null;
}
