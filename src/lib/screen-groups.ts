import type { Screen } from "./demo-data";

export type ScreenGroup = { label: string; screenIds: string[] };

/**
 * Screens that can be chosen together: every TV, then those sharing a campus or a tag.
 * Phone pages are public, so they are only ever chosen on their own.
 */
export function screenGroups(screens: Pick<Screen, "id" | "campus" | "tags" | "phoneSlug">[]): ScreenGroup[] {
  const tvs = screens.filter((screen) => !screen.phoneSlug);
  // Capitals are ignored, so "Students" and "students" are one group.
  function shared(namesOf: (screen: (typeof tvs)[number]) => string[]) {
    const groups = new Map<string, ScreenGroup>();
    for (const screen of tvs) {
      for (const [key, label] of new Map(namesOf(screen).map((name) => [name.toLowerCase(), name]))) {
        const group = groups.get(key) ?? { label, screenIds: [] };
        group.screenIds.push(screen.id);
        groups.set(key, group);
      }
    }
    return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));
  }
  return [
    { label: "All TVs", screenIds: tvs.map((screen) => screen.id) },
    ...shared((screen) => [screen.campus]),
    ...shared((screen) => screen.tags),
    { label: "Student phones", screenIds: screens.filter((screen) => screen.phoneSlug).map((screen) => screen.id) },
  ].filter((group) => group.screenIds.length > 1);
}

/** Adds the whole group, or removes it when all of it is already chosen. */
export function toggleScreenGroup(selectedIds: string[], { screenIds }: ScreenGroup): string[] {
  return screenIds.every((id) => selectedIds.includes(id))
    ? selectedIds.filter((id) => !screenIds.includes(id))
    : [...new Set([...selectedIds, ...screenIds])];
}
