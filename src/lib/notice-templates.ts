import { parseCampaignContent, type CampaignContent } from "./campaign-content.ts";

/** Wording to reuse. Dates and screens are left out because they change every time. */
export type NoticeTemplate = Pick<CampaignContent, "urgency" | "displayDurationSeconds" | "copyBlocks"> & { id: string; name: string };

export function parseNoticeTemplate(value: unknown): Omit<NoticeTemplate, "id"> {
  const input = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const { title, urgency, displayDurationSeconds, copyBlocks } = parseCampaignContent({
    ...input, title: typeof input.name === "string" ? input.name.trim() : "", timezone: "UTC", startsAt: null, endsAt: null, repeat: null,
  });
  return { name: title, urgency, displayDurationSeconds, copyBlocks };
}

/** Fills in the wording and keeps any dates already chosen. */
export function applyNoticeTemplate(content: CampaignContent, { name, urgency, displayDurationSeconds, copyBlocks }: NoticeTemplate): CampaignContent {
  return { ...content, title: name, urgency, displayDurationSeconds, copyBlocks };
}
