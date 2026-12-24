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
