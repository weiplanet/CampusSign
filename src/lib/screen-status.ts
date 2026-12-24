import type { Screen } from "@/lib/demo-data";

// A player polls /api/player/<id>/active every five seconds, so three minutes of
// silence means several missed polls rather than one slow request.
export const SCREEN_OFFLINE_AFTER_SECONDS = 180;

/**
 * Three states, because "a screen nobody has set up yet" and "a screen that
 * stopped reporting" need different work from different people.
 */
export function screenStatusFromHeartbeat(lastSeenAt: string | null, now: Date = new Date()): Screen["status"] {
  if (!lastSeenAt) return "unpaired";
  const elapsedSeconds = (now.getTime() - new Date(lastSeenAt).getTime()) / 1_000;
  return elapsedSeconds <= SCREEN_OFFLINE_AFTER_SECONDS ? "online" : "offline";
}

type ScreenRow = Pick<Screen, "id" | "name" | "campus" | "location" | "orientation" | "timezone"> & {
  tags: string[] | null;
  last_seen_at: string | null;
  /** Missing until the phone notices migration is applied. */
  phone_slug?: string | null;
};

export function screenFromRow(row: ScreenRow): Screen {
  const { id, name, campus, location, orientation, timezone } = row;
  const phoneSlug = row.phone_slug ?? null;
  return {
    id, name, campus, location, orientation, timezone, phoneSlug,
    tags: row.tags ?? [],
    lastSeenAt: row.last_seen_at,
    // A phone page has no player to go quiet: it is up whenever this app is.
    status: phoneSlug ? "online" : screenStatusFromHeartbeat(row.last_seen_at),
  };
}

/** Reads as the tail of "Online · ", so it starts lowercase. Empty when unpaired. */
export function formatLastSeen(lastSeenAt: string | null, now: Date = new Date()): string {
  if (!lastSeenAt) return "";
  const elapsedSeconds = Math.max(0, Math.round((now.getTime() - new Date(lastSeenAt).getTime()) / 1_000));
  if (elapsedSeconds < 60) return "last seen just now";
  const minutes = Math.round(elapsedSeconds / 60);
  if (minutes < 60) return `last seen ${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `last seen ${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  return `last seen ${days} day${days === 1 ? "" : "s"} ago`;
}

export function screenStatusLabel(status: Screen["status"]) {
  if (status === "online") return "Online";
  return status === "offline" ? "Offline" : "Waiting for a player";
}

/** The whole status line: "Online · last seen just now", or just the label. */
export function screenStatusLine(screen: Pick<Screen, "status" | "lastSeenAt">, now: Date = new Date()): string {
  const tail = formatLastSeen(screen.lastSeenAt, now);
  return tail ? `${screenStatusLabel(screen.status)} · ${tail}` : screenStatusLabel(screen.status);
}
