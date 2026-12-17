import type { Screen } from "@/lib/demo-data";

type RotationLike = {
  screenId: string;
  items: unknown[];
  activeItems: unknown[];
  slideCount: number;
  durationSeconds: number;
  nowPlaying: string | null;
};

export type WallEntry<TRotation extends RotationLike = RotationLike> = {
  screen: Screen;
  rotation: TRotation | undefined;
  /** Something in the rotation is scheduled to be on the glass right now. */
  playing: boolean;
  /** Playing, but the screen has stopped reporting, so nobody is reading it. */
  unseen: boolean;
};

// Screens a person has to act on come first: content playing to a dark screen,
// then dark screens, then screens with nothing live, then the healthy ones.
export function attentionRank(entry: WallEntry): number {
  if (entry.unseen) return 0;
  if (entry.screen.status !== "online") return 1;
  if (!entry.playing) return 2;
  return 3;
}

export function buildWall<TRotation extends RotationLike>(screens: Screen[], rotations: TRotation[]): WallEntry<TRotation>[] {
  const byScreen = new Map(rotations.map((rotation) => [rotation.screenId, rotation]));
  const entries = screens.map((screen) => {
    const rotation = byScreen.get(screen.id);
    const playing = Boolean(rotation?.activeItems.length);
    return { screen, rotation, playing, unseen: playing && screen.status !== "online" };
  });
  return entries.sort((a, b) => attentionRank(a) - attentionRank(b) || a.screen.name.localeCompare(b.screen.name));
}

export type OnAirNotice<TRotation extends RotationLike = RotationLike> = {
  title: string;
  entries: WallEntry<TRotation>[];
};

/**
 * One line per notice rather than per screen: the same announcement on three
 * screens is one thing on air, and reading it three times suggests three.
 * Keeps the attention order buildWall put the screens in.
 */
export function onAirNotices<TRotation extends RotationLike>(entries: WallEntry<TRotation>[]): OnAirNotice<TRotation>[] {
  const byTitle = new Map<string, WallEntry<TRotation>[]>();
  for (const entry of entries) {
    const title = entry.playing ? entry.rotation?.nowPlaying : null;
    if (!title) continue;
    const carrying = byTitle.get(title);
    if (carrying) carrying.push(entry);
    else byTitle.set(title, [entry]);
  }
  return [...byTitle].map(([title, carrying]) => ({ title, entries: carrying }));
}

/** Where a notice is playing, and how much of that reach is dark. */
export function noticeReach(notice: OnAirNotice): string {
  const names = notice.entries.map((entry) => entry.screen.name);
  const where = names.length === 1
    ? `${names[0]} · ${notice.entries[0].screen.campus}`
    : names.length === 2
      ? names.join(" and ")
      : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
  const dark = notice.entries.filter((entry) => entry.unseen).length;
  if (dark === 0) return where;
  if (dark === names.length) return `${where} · ${names.length === 1 ? "screen is dark" : "every screen is dark"}`;
  return `${where} · ${dark} of ${names.length} screens are dark`;
}

export function networkSummary(entries: WallEntry[]): string[] {
  if (entries.length === 0) return [];
  const playing = entries.filter((entry) => entry.playing && entry.screen.status === "online").length;
  const campuses = new Set(entries.map((entry) => entry.screen.campus)).size;
  const sentences = [
    `${entries.length} screen${entries.length === 1 ? "" : "s"} across ${campuses} campus${campuses === 1 ? "" : "es"}, ${playing} showing content right now.`,
  ];
  const unseen = entries.filter((entry) => entry.unseen).length;
  if (unseen) sentences.push(`${unseen === 1 ? "One screen is" : `${unseen} screens are`} carrying live content that nobody can see.`);
  return sentences;
}
