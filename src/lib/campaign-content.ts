import { repeatProblem, type CampaignSchedule, type WeeklyRepeat } from "./campaign-schedule.ts";

export const supportedLanguages = {
  en: "English",
  fr: "French",
  es: "Spanish",
  "zh-Hans": "Simplified Chinese",
  "zh-Hant": "Traditional Chinese",
  pa: "Punjabi",
  tl: "Tagalog",
  ar: "Arabic",
  ko: "Korean",
  ja: "Japanese",
  vi: "Vietnamese",
} as const;

export type SupportedLanguageCode = keyof typeof supportedLanguages;

/** Set explicitly, because Arabic copy can open with a Latin name or a number. */
export function languageDirection(languageCode: string): "rtl" | "ltr" {
  return languageCode === "ar" ? "rtl" : "ltr";
}

/** Lowest first. A screen shows only the highest of these that is live. */
export const urgencies = ["standby", "normal", "important", "emergency"] as const;
export type Urgency = (typeof urgencies)[number];

export function urgencyFrom(value: unknown): Urgency {
  return urgencies.find((urgency) => urgency === value) ?? "normal";
}

/** The items a screen shows now, given everything that is live on it. */
export function highestUrgency<T extends { urgency: Urgency }>(items: T[]): T[] {
  const highest = Math.max(...items.map((item) => urgencies.indexOf(item.urgency)));
  return items.filter((item) => urgencies.indexOf(item.urgency) === highest);
}

export type CampaignCopyBlock = {
  languageCode: SupportedLanguageCode;
  languageName: string;
  headline: string;
  body: string;
};

export type CampaignContent = CampaignSchedule & {
  title: string;
  urgency: Urgency;
  displayDurationSeconds: number;
  copyBlocks: CampaignCopyBlock[];
};

export const defaultDisplayDurationSeconds = 12;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isBoundedString(value: unknown, min: number, max: number): value is string {
  return typeof value === "string" && value.length >= min && value.length <= max;
}

function isIsoDateOrNull(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && !Number.isNaN(Date.parse(value)));
}

export function createCampaignCopyBlock(languageCode: SupportedLanguageCode): CampaignCopyBlock {
  return { languageCode, languageName: supportedLanguages[languageCode], headline: "", body: "" };
}

export function createDraftCampaignContent(input: { timezone: string; languageCode: SupportedLanguageCode }): CampaignContent {
  return {
    title: "",
    urgency: "normal",
    timezone: input.timezone,
    displayDurationSeconds: defaultDisplayDurationSeconds,
    startsAt: null,
    endsAt: null,
    repeat: null,
    copyBlocks: [createCampaignCopyBlock(input.languageCode)],
  };
}

/** A copy to edit and publish separately. It needs its own dates, but keeps any repeat. */
export function duplicateCampaignContent(content: CampaignContent): CampaignContent {
  const title = content.title.startsWith("Copy of ") ? content.title : `Copy of ${content.title}`;
  // Trim to the title limit without leaving half of an emoji behind.
  return { ...content, title: title.slice(0, 100).replace(/[\uD800-\uDBFF]$/, ""), startsAt: null, endsAt: null };
}

export function parseCampaignFields(value: unknown, maxSeconds = 60): Omit<CampaignContent, "copyBlocks"> {
  if (!isObject(value)) throw new Error("The campaign content is invalid.");
  if (!isBoundedString(value.title, 1, 100)) throw new Error("Campaign title is invalid.");
  if (!(urgencies as readonly unknown[]).includes(value.urgency)) throw new Error("Campaign urgency is invalid.");
  if (!isBoundedString(value.timezone, 1, 80)) throw new Error("Campaign timezone is invalid.");
  if (!Number.isInteger(value.displayDurationSeconds) || Number(value.displayDurationSeconds) < 5 || Number(value.displayDurationSeconds) > maxSeconds) throw new Error("Display duration is invalid.");
  if (!isIsoDateOrNull(value.startsAt) || !isIsoDateOrNull(value.endsAt)) throw new Error("Campaign schedule is invalid.");
  if (value.startsAt && value.endsAt && Date.parse(value.endsAt) <= Date.parse(value.startsAt)) throw new Error("Campaign end time must follow its start time.");
  // Older demo cookies have no repeat.
  const repeat = value.repeat ?? null;
  if (repeatProblem(repeat)) throw new Error("Campaign repeat is invalid.");
  return {
    title: value.title,
    urgency: value.urgency as Urgency,
    timezone: value.timezone,
    displayDurationSeconds: Number(value.displayDurationSeconds),
    startsAt: value.startsAt,
    endsAt: value.endsAt,
    repeat: repeat as WeeklyRepeat | null,
  };
}

export function parseCampaignContent(value: unknown): CampaignContent {
  const fields = parseCampaignFields(value);
  if (!isObject(value) || !Array.isArray(value.copyBlocks) || value.copyBlocks.length < 1) throw new Error("A campaign needs at least one copy block.");

  const copyBlocks = value.copyBlocks.map((block) => {
    if (!isObject(block)) throw new Error("A campaign copy block is invalid.");
    const code = block.languageCode;
    if (typeof code !== "string" || !(code in supportedLanguages)) throw new Error("A campaign language is unsupported.");
    if (!isBoundedString(block.languageName, 2, 60) || !isBoundedString(block.headline, 1, 100) || !isBoundedString(block.body, 1, 300)) throw new Error("Campaign copy exceeds display limits.");
    return { languageCode: code as SupportedLanguageCode, languageName: block.languageName, headline: block.headline, body: block.body };
  });
  if (new Set(copyBlocks.map((block) => block.languageCode)).size !== copyBlocks.length) throw new Error("Campaign languages must be unique.");

  return { ...fields, copyBlocks };
}
