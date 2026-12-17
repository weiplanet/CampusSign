import type { CampaignSummary } from "@/lib/studio-data";

export function campaignDisplayState(campaign: Pick<CampaignSummary, "status" | "startsAt" | "endsAt">, now: Date) {
  if (campaign.status === "expired" || (campaign.endsAt && new Date(campaign.endsAt) <= now)) return { key: "expired", label: "Expired" };
  if (campaign.status === "published" && campaign.startsAt && new Date(campaign.startsAt) > now) return { key: "scheduled", label: "Scheduled" };
  if (campaign.status === "published") return { key: "live", label: "Live" };
  if (campaign.status === "approved") return { key: "approved", label: "Approved" };
  return { key: "draft", label: "Draft" };
}

export type CampaignReach = {
  /** Target screens that are reporting in, so somebody could be reading this. */
  reaching: number;
  /** Target screens that have gone quiet, or never reported at all. */
  dark: number;
  targets: number;
};

/**
 * How much of a live campaign's audience is actually seeing it. Only meaningful
 * while the campaign is live: a draft reaching nobody is not news.
 */
export function campaignReach(
  campaign: Pick<CampaignSummary, "status" | "startsAt" | "endsAt" | "targetScreenIds">,
  screens: { id: string; status: "online" | "offline" | "unpaired" }[],
  now: Date,
): CampaignReach | null {
  if (campaignDisplayState(campaign, now).key !== "live") return null;
  const statusById = new Map(screens.map((screen) => [screen.id, screen.status]));
  const targets = campaign.targetScreenIds.filter((id) => statusById.has(id));
  if (targets.length === 0) return null;
  const reaching = targets.filter((id) => statusById.get(id) === "online").length;
  return { reaching, dark: targets.length - reaching, targets: targets.length };
}

/** One sentence for a live campaign whose screens are not all working. */
export function campaignReachNote(reach: CampaignReach | null): string | null {
  if (!reach || reach.dark === 0) return null;
  if (reach.reaching === 0) return reach.targets === 1 ? "Live, but its screen is dark, so nobody is reading it" : `Live, but all ${reach.targets} screens are dark, so nobody is reading it`;
  return `Reaching ${reach.reaching} of ${reach.targets} screens; ${reach.dark === 1 ? "one is dark" : `${reach.dark} are dark`}`;
}

/** The scheduled campaign that starts soonest, for "nothing is on air yet" copy. */
export function nextScheduledCampaign<T extends Pick<CampaignSummary, "status" | "startsAt" | "endsAt">>(campaigns: T[], now: Date): T | undefined {
  return campaigns
    .filter((campaign) => campaign.startsAt && campaignDisplayState(campaign, now).key === "scheduled")
    .sort((a, b) => Date.parse(a.startsAt ?? "") - Date.parse(b.startsAt ?? ""))[0];
}

const rotationKindLabels = { text: "Announcement", image: "Image", video: "Video", document: "PDF" } as const;

export function rotationKindLabel(kind: keyof typeof rotationKindLabels) {
  return rotationKindLabels[kind];
}

const urgencyLabels = { normal: "Normal", important: "Important", emergency: "Emergency" } as const;

/** One source for the priority words, so a select never prints the stored value. */
export function urgencyLabel(urgency: keyof typeof urgencyLabels) {
  return urgencyLabels[urgency];
}

const rotationStateLabels = { live: "Live", scheduled: "Scheduled", expired: "Expired", inactive: "Inactive" } as const;

/** The state as a word for a chip, matching campaignDisplayState's vocabulary. */
export function rotationStateLabel(state: keyof typeof rotationStateLabels) {
  return rotationStateLabels[state];
}

export function formatCampaignTime(campaign: Pick<CampaignSummary, "startsAt" | "endsAt">, timeZone: string) {
  if (!campaign.startsAt) return "Timing not set";
  const formatter = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone });
  const start = formatter.format(new Date(campaign.startsAt));
  if (!campaign.endsAt) return `Starts ${start}`;
  return `${start} – ${formatter.format(new Date(campaign.endsAt))}`;
}
