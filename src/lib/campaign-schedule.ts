/** Days are 1 for Monday to 7 for Sunday. Times are local, such as "08:30". */
export type WeeklyRepeat = { days: number[]; from: string; until: string };

export type CampaignSchedule = {
  startsAt: string | null;
  endsAt: string | null;
  timezone: string;
  /** Null shows the campaign from its start to its end without a break. */
  repeat: WeeklyRepeat | null;
};

type ZonedDateTimeParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

function getZonedParts(date: Date, timeZone: string): ZonedDateTimeParts | null {
  if (Number.isNaN(date.getTime())) return null;

  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return {
      year: Number(values.year),
      month: Number(values.month),
      day: Number(values.day),
      hour: Number(values.hour),
      minute: Number(values.minute),
    };
  } catch {
    return null;
  }
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

/** A notice whose end time has passed can be published, but no screen will show it. */
export function hasEnded(endsAt: string | null, now: Date = new Date()) {
  return endsAt !== null && Date.parse(endsAt) <= now.getTime();
}

export function toZonedDateTimeLocal(value: string | null, timeZone: string) {
  if (!value) return "";
  const parts = getZonedParts(new Date(value), timeZone);
  if (!parts) return "";
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

export function zonedDateTimeLocalToIso(value: string, timeZone: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;

  const [, year, month, day, hour, minute] = match.map(Number);
  const wallTime = Date.UTC(year, month - 1, day, hour, minute);
  let instant = wallTime;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = getZonedParts(new Date(instant), timeZone);
    if (!parts) return null;
    const offset = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) - instant;
    const nextInstant = wallTime - offset;
    if (nextInstant === instant) break;
    instant = nextInstant;
  }

  const isoValue = new Date(instant).toISOString();
  return toZonedDateTimeLocal(isoValue, timeZone) === value ? isoValue : null;
}

const localTime = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Why a repeat cannot be saved, or null when it can. */
export function repeatProblem(value: unknown): string | null {
  if (value === null) return null;
  const { days, from, until } = (typeof value === "object" ? value : {}) as Partial<Record<keyof WeeklyRepeat, unknown>>;
  if (!Array.isArray(days) || !days.every((day) => Number.isInteger(day) && day >= 1 && day <= 7) || new Set(days).size !== days.length) return "The repeat days are invalid.";
  if (!days.length) return "Choose at least one day.";
  if (typeof from !== "string" || typeof until !== "string" || !localTime.test(from) || !localTime.test(until)) return "Choose a time to show from and until.";
  if (until <= from) return "The “until” time must be later the same day.";
  return null;
}

/** When the campaign is next on screens: `now` itself while it is showing, or null when it never will be again. */
export function nextShowing({ startsAt, endsAt, timezone, repeat }: CampaignSchedule, now: Date): Date | null {
  if (!startsAt || !endsAt) return null;
  const earliest = Math.max(Date.parse(startsAt), now.getTime());
  const end = Date.parse(endsAt);
  if (!(earliest < end)) return null;
  if (!repeat) return new Date(earliest);

  const [date, time] = toZonedDateTimeLocal(new Date(earliest).toISOString(), timezone).split("T");
  if (!time) return null;
  for (let offset = 0; offset <= 14; offset += 1) {
    const day = new Date(Date.parse(`${date}T00:00:00Z`) + offset * 86_400_000);
    if (!repeat.days.includes(day.getUTCDay() || 7)) continue;
    if (offset === 0 && time >= repeat.until) continue;
    if (offset === 0 && time >= repeat.from) return new Date(earliest);
    const opens = zonedDateTimeLocalToIso(`${day.toISOString().slice(0, 10)}T${repeat.from}`, timezone);
    // Null when clocks skip that time, so two weeks are searched.
    if (opens) return Date.parse(opens) < end ? new Date(opens) : null;
  }
  return null;
}

/** When a campaign that is showing now stops, for this day's hours or for good. */
export function showsUntil({ endsAt, timezone, repeat }: CampaignSchedule, now: Date): string | null {
  if (!endsAt || !repeat) return endsAt;
  const closes = zonedDateTimeLocalToIso(`${toZonedDateTimeLocal(now.toISOString(), timezone).slice(0, 10)}T${repeat.until}`, timezone);
  return closes && Date.parse(closes) < Date.parse(endsAt) ? closes : endsAt;
}

/** True when publishing this would put it on no screen, now or later. */
export function neverShows(schedule: CampaignSchedule, now: Date = new Date()) {
  return hasEnded(schedule.endsAt, now)
    || Boolean(schedule.repeat && schedule.startsAt && schedule.endsAt && !nextShowing(schedule, now));
}

type RepeatRow = { repeat_days: number[] | null; repeat_from: string | null; repeat_until: string | null };

/** The database returns times with seconds. */
export function repeatFromRow(row: RepeatRow): WeeklyRepeat | null {
  if (!row.repeat_days || !row.repeat_from || !row.repeat_until) return null;
  return { days: row.repeat_days, from: row.repeat_from.slice(0, 5), until: row.repeat_until.slice(0, 5) };
}

export function repeatArguments(repeat: WeeklyRepeat | null) {
  return { campaign_repeat_days: repeat?.days ?? null, campaign_repeat_from: repeat?.from ?? null, campaign_repeat_until: repeat?.until ?? null };
}
