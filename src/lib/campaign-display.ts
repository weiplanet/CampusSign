import type { CampaignSummary } from "@/lib/studio-data";
import { nextShowing, type CampaignSchedule, type WeeklyRepeat } from "./campaign-schedule.ts";

type Scheduled = CampaignSchedule & Pick<CampaignSummary, "status">;

export function campaignDisplayState(campaign: Scheduled, now: Date) {
  if (campaign.status === "expired" || (campaign.endsAt && new Date(campaign.endsAt) <= now)) return { key: "expired", label: "Expired" };
  if (campaign.status === "published" && campaign.startsAt && new Date(campaign.startsAt) > now) return { key: "scheduled", label: "Scheduled" };
  if (campaign.status === "published" && campaign.repeat) {
    const next = nextShowing(campaign, now);
    if (!next) return { key: "expired", label: "Expired" };
    if (next > now) return { key: "scheduled", label: "Scheduled" };
  }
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
  campaign: Scheduled & Pick<CampaignSummary, "targetScreenIds">,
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

/** The scheduled campaign that shows soonest, for "nothing is on air yet" copy. */
export function nextScheduledCampaign<T extends Scheduled>(campaigns: T[], now: Date): T | undefined {
  return campaigns
    .filter((campaign) => campaign.startsAt && campaignDisplayState(campaign, now).key === "scheduled")
    .map((campaign) => ({ campaign, at: nextShowing(campaign, now)?.getTime() ?? Date.parse(campaign.startsAt ?? "") }))
    .sort((a, b) => a.at - b.at)[0]?.campaign;
}

const rotationKindLabels = { text: "Announcement", image: "Image", video: "Video", document: "PDF" } as const;

export function rotationKindLabel(kind: keyof typeof rotationKindLabels) {
  return rotationKindLabels[kind];
}

const urgencyLabels = { standby: "Standby", normal: "Normal", important: "Important", emergency: "Emergency" } as const;

/** One source for the priority words, so a select never prints the stored value. */
export function urgencyLabel(urgency: keyof typeof urgencyLabels) {
  return urgencyLabels[urgency];
}

const rotationStateLabels = { live: "Live", scheduled: "Scheduled", expired: "Expired", inactive: "Inactive" } as const;

/** The state as a word for a chip, matching campaignDisplayState's vocabulary. */
export function rotationStateLabel(state: keyof typeof rotationStateLabels) {
  return rotationStateLabels[state];
}

export const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

/** Such as "Mon, Wed, 8:00 a.m. – 9:00 a.m.". The hours are local to the campaign's timezone. */
export function formatRepeat({ days, from, until }: WeeklyRepeat) {
  const time = new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
  const clock = (value: string) => time.format(new Date(`1970-01-01T${value}:00Z`));
  const chosen = days.toSorted((a, b) => a - b);
  const names = chosen.length === 7 ? "Every day" : chosen.join() === "1,2,3,4,5" ? "Weekdays" : chosen.map((day) => weekdays[day - 1].slice(0, 3)).join(", ");
  return `${names}, ${clock(from)} – ${clock(until)}`;
}

export function formatCampaignTime(campaign: CampaignSchedule, timeZone: string) {
  if (!campaign.startsAt) return "Timing not set";
  const formatter = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone });
  const start = formatter.format(new Date(campaign.startsAt));
  const run = campaign.endsAt ? `${start} – ${formatter.format(new Date(campaign.endsAt))}` : `Starts ${start}`;
  if (!campaign.repeat) return run;
  return `${formatRepeat(campaign.repeat)}${campaign.timezone === timeZone ? "" : ` (${campaign.timezone})`} · ${run}`;
}
