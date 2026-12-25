import type { CampaignContent, CampaignCopyBlock } from "./campaign-content";
import type { MediaAsset } from "./media-data";
import type { NoticeTemplate } from "./notice-templates";
import type { CampaignSummary } from "./studio-data";

export type Screen = {
  id: string;
  name: string;
  campus: string;
  location: string;
  tags: string[];
  orientation: "landscape" | "portrait";
  /** Derived from the heartbeat: reporting, gone quiet, or never set up. */
  status: "online" | "offline" | "unpaired";
  lastSeenAt: string | null;
  /** Null means the screen follows the workspace timezone. */
  timezone: string | null;
  /** Link name of a public phone page. Null means a TV. */
  phoneSlug: string | null;
};

export type DemoCampaign = {
  id: string;
  status: "draft" | "published";
  content: CampaignContent;
  screenIds: string[];
  assetId?: string;
  createdAt: string;
};

export type DemoChanges = { edits: DemoCampaign[]; orders: Record<string, string[]>; deleted: string[]; templates?: NoticeTemplate[] };

const displays = [
  ["Main entrance", "Cedar Heights", "Welcome desk", "Entrance"],
  ["Student lounge", "Cedar Heights", "Second floor", "Students"],
  ["Reception", "Maple Grove", "North building", "Entrance"],
  ["Learning commons", "Maple Grove", "Library", "Students"],
  ["Arts hall", "Harbour Point", "Studio wing", "Arts"],
  ["Gym lobby", "Harbour Point", "Athletics centre", "Sports"],
  ["Student phones", "Cedar Heights", "Phone page", "Phones", "demo-cedar-heights"],
  ["Student phones", "Maple Grove", "Phone page", "Phones", "demo-maple-grove"],
];

export const demoScreenIds = displays.map((_, index) => {
  const n = String(index + 1);
  return `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`;
});

const files = [
  ["Book exchange", "books.png", 33300, "image", "image/png"],
  ["Open house guide", "guide.pdf", 114586, "document", "application/pdf"],
  ["Art club", "art.mp4", 300146, "video", "video/mp4"],
  ["Trail day", "trail.png", 26020, "image", "image/png"],
] as const;
export const demoAssetIds = files.map((_, i) => `ab000000-0000-4000-8000-00000000000${i}`);

function seedCampaigns(now: number): DemoCampaign[] {
  const hour = 3600000;
  const anchor = Math.floor(now / hour) * hour;
  const at = (hours: number) => new Date(anchor + hours * hour).toISOString();
  const campaigns: DemoCampaign[] = [];
  function add(title: string, targets: number[], copy: CampaignCopyBlock[] | number, start = -6, end = 24, draft = false) {
    const index = campaigns.length;
    campaigns.push({
      id: `cd000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      createdAt: at(-72 - index),
      status: draft ? "draft" : "published",
      screenIds: targets.map((n) => demoScreenIds[n - 1]),
      assetId: typeof copy === "number" ? demoAssetIds[copy] : undefined,
      content: {
        title, urgency: "normal", timezone: "America/Vancouver", displayDurationSeconds: 6,
        startsAt: at(start), endsAt: at(end), repeat: null, copyBlocks: typeof copy === "number" ? [] : copy,
      },
    });
  }
  const english = (headline: string, body: string): CampaignCopyBlock => ({ languageCode: "en", languageName: "English", headline, body });
  add("Family welcome night", [1, 3, 5, 7, 8], [
    english("Meet your teachers", "Join us in the library at 6 pm. Student guides will meet families at the main entrance."),
    { languageCode: "fr", languageName: "French", headline: "Rencontrez vos enseignants", body: "Rendez-vous à la bibliothèque à 18 h. Des élèves guideront les familles depuis l’entrée principale." },
    { languageCode: "zh-Hans", languageName: "Simplified Chinese", headline: "家长见面会", body: "请各位家长于下午六点到图书馆集合。学生志愿者将在学校正门迎接大家。" },
  ]);
  add("Friday book exchange", [2, 4, 7], 0);
  add("Open house directions", [1, 3, 7], 1);
  add("After-school art club", [2, 5, 8], 2);
  add("Garden volunteers", [1, 2], [english("Help plant the school garden", "Meet by the greenhouse after lunch. Gloves and tools provided.")], -1, 12, true);
  add("Science fair registration", [3, 4], [english("Bring your experiments", "Register your team in room 12 before Friday.")], 3, 48);
  add("Library hours", [4, 8], [english("Study space open until 5", "Reserve a quiet room at the library desk.")]);
  add("School photo day", [1, 3], [english("Class photos today", "Please meet your teacher in the gym.")], -48, -24);
  add("Basketball practice", [6], [english("Team practice", "Bring indoor shoes and a water bottle.")], 5, 10);
  add("Student council", [5], [english("Have your say", "Bring your ideas to the council meeting in room 14.")], 4, 24, true);
  return campaigns;
}

const sampleTemplates: NoticeTemplate[] = [
  {
    id: "ef000000-0000-4000-8000-000000000001", name: "School closed", urgency: "emergency", displayDurationSeconds: 12,
    copyBlocks: [
      { languageCode: "en", languageName: "English", headline: "School is closed today", body: "All classes and activities are cancelled. Check your email for updates." },
      { languageCode: "fr", languageName: "French", headline: "L’école est fermée aujourd’hui", body: "Tous les cours et activités sont annulés. Consultez vos courriels pour les mises à jour." },
    ],
  },
  {
    id: "ef000000-0000-4000-8000-000000000002", name: "Club meeting", urgency: "normal", displayDurationSeconds: 10,
    copyBlocks: [{ languageCode: "en", languageName: "English", headline: "Club meeting this week", body: "New members are welcome. Meet in room 12 after class." }],
  },
];

export function demoWorkspace(changes: DemoChanges = { edits: [], orders: {}, deleted: [] }, now = Date.now()) {
  const screens = displays.map(([name, campus, location, tag, phoneSlug = null], i): Screen => ({
    id: demoScreenIds[i], name, campus, location, tags: [tag], timezone: null, phoneSlug,
    orientation: i === 2 || phoneSlug ? "portrait" : "landscape",
    status: i === 5 ? "unpaired" : i === 3 ? "offline" : "online",
    lastSeenAt: i === 5 || phoneSlug ? null : new Date(now - (i === 3 ? 42 * 60000 : 15000)).toISOString(),
  }));
  const replaced = new Set([...changes.edits.map((c) => c.id), ...changes.deleted]);
  const campaigns = [...changes.edits, ...seedCampaigns(now).filter((c) => !replaced.has(c.id))];
  const summaries = campaigns.map(({ id, status, content, screenIds, assetId, createdAt }): CampaignSummary => ({
    id, status, createdAt, title: content.title, urgency: content.urgency, startsAt: content.startsAt, endsAt: content.endsAt,
    timezone: content.timezone, repeat: content.repeat,
    targetCount: screenIds.length, targetScreenIds: screenIds, firstScreenId: screenIds[0] ?? null,
    languageCount: content.copyBlocks.length, isMedia: Boolean(assetId),
  }));
  const assets = files.map(([title, file, sizeBytes, kind, mimeType], i): MediaAsset => {
    const pagePaths = kind === "document" ? ["/demo/guide-1.png", "/demo/guide-2.png"] : [];
    const storagePath = `/demo/${file}`;
    const usedIn = campaigns.filter((c) => c.assetId === demoAssetIds[i]);
    return {
      id: demoAssetIds[i], title, kind, mimeType, sizeBytes, storagePath, pagePaths, pageUrls: pagePaths,
      createdAt: new Date(now - 7 * 86400000).toISOString(),
      previewUrl: pagePaths[0] ?? storagePath, pageCount: pagePaths.length,
      storageBytes: sizeBytes + (pagePaths.length ? 67953 : 0),
      campaignCount: usedIn.length,
      campaigns: usedIn.map(({ id, content }) => ({ id, title: content.title })),
    };
  });
  function playlist(screenId: string) {
    const ordered = changes.orders[screenId] ?? [];
    const rank = (id: string) => ordered.includes(id) ? ordered.indexOf(id) : ordered.length;
    return campaigns.filter((c) => c.status === "published" && c.screenIds.includes(screenId))
      .sort((a, b) => rank(a.id) - rank(b.id));
  }
  const templates = [...(changes.templates ?? []), ...sampleTemplates.filter((t) => !changes.deleted.includes(t.id))]
    .sort((a, b) => a.name.localeCompare(b.name));
  return { screens, campaigns, summaries, assets, playlist, templates, changes };
}

