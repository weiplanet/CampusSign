export type NewScreenInput = {
  name: string;
  campus: string;
  location: string;
  tags: string[];
  orientation: "landscape" | "portrait";
  /** Null means the screen follows the workspace timezone. */
  timezone: string | null;
};

export function isSupportedTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

type ParseResult =
  | { data: NewScreenInput; error: null }
  | { data: null; error: string };

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function parseNewScreenInput(value: unknown): ParseResult {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { data: null, error: "Enter the screen details." };
  }

  const input = value as Record<string, unknown>;
  const name = cleanText(input.name);
  const campus = cleanText(input.campus);
  const location = cleanText(input.location);
  const orientation = input.orientation;

  if (name.length < 2 || name.length > 100) {
    return { data: null, error: "Screen name must be between 2 and 100 characters." };
  }
  if (campus.length < 2 || campus.length > 100) {
    return { data: null, error: "Campus must be between 2 and 100 characters." };
  }
  if (location.length > 120) {
    return { data: null, error: "Location must be 120 characters or fewer." };
  }
  if (orientation !== "landscape" && orientation !== "portrait") {
    return { data: null, error: "Choose a valid screen orientation." };
  }

  const rawTags = Array.isArray(input.tags) ? input.tags : [];
  if (!rawTags.every((tag) => typeof tag === "string")) {
    return { data: null, error: "Tags must be text values." };
  }

  const tags = [...new Set(rawTags.map((tag) => tag.trim()).filter(Boolean))];
  if (tags.length > 10 || tags.some((tag) => tag.length > 30)) {
    return { data: null, error: "Use up to 10 tags, with 30 characters or fewer per tag." };
  }

  const timezone = cleanText(input.timezone);
  if (timezone && (timezone.length > 60 || !isSupportedTimeZone(timezone))) {
    return { data: null, error: "Enter a timezone such as America/Toronto, or leave it blank to follow the workspace." };
  }
  return { data: { name, campus, location, tags, orientation, timezone: timezone || null }, error: null };
}
