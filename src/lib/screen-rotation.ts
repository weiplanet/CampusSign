import "server-only";
import { nextShowing, repeatFromRow, type WeeklyRepeat } from "@/lib/campaign-schedule";
import type { Screen } from "@/lib/demo-data";
import { getDemo } from "@/lib/demo-session";
import { screenFromRow } from "@/lib/screen-status";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type RotationState = "live" | "scheduled" | "expired" | "inactive";

export type ScreenRotationItem = {
  id: string;
  campaignId: string;
  title: string;
  kind: "text" | "image" | "video" | "document";
  urgency: "normal" | "important" | "emergency";
  state: RotationState;
  startsAt: string | null;
  endsAt: string | null;
  timezone: string;
  repeat: WeeklyRepeat | null;
  position: number;
  slideCount: number;
  durationSeconds: number;
  languages: string[];
};

export type ScreenRotation = {
  id: string;
  screenId: string;
  name: string;
  updatedAt: string;
  items: ScreenRotationItem[];
  activeItems: ScreenRotationItem[];
  slideCount: number;
  durationSeconds: number;
  nowPlaying: string | null;
};

type CampaignRow = {
  id: string;
  title: string;
  urgency: string;
  timezone: string;
  status: string;
  priority: number;
  starts_at: string | null;
  ends_at: string | null;
  repeat_days: number[] | null;
  repeat_from: string | null;
  repeat_until: string | null;
  display_duration_seconds: number;
  media_duration_seconds: number | null;
  media_assets: { kind: "image" | "video" | "document"; title: string; media_asset_pages: Array<{ page_number: number }> } | null;
  campaign_variants: Array<{ language_name: string }>;
};

type PlaylistRow = {
  id: string;
  screen_id: string;
  name: string;
  updated_at: string;
  playlist_items: Array<{ id: string; position: number; campaign_id: string; campaigns: CampaignRow | null }>;
};

const rotationSelect = `
  id,
  screen_id,
  name,
  updated_at,
  playlist_items (
    id,
    position,
    campaign_id,
    campaigns (
      id,
      title,
      urgency,
      timezone,
      status,
      priority,
      starts_at,
      ends_at,
      repeat_days,
      repeat_from,
      repeat_until,
      display_duration_seconds,
      media_duration_seconds,
      media_assets (kind,title,media_asset_pages(page_number)),
      campaign_variants (language_name)
    )
  )
`;

function rotationState(campaign: Pick<CampaignRow, "status" | "starts_at" | "ends_at" | "timezone">, repeat: WeeklyRepeat | null, now: number): RotationState {
  if (campaign.status !== "published") return "inactive";
  const startsAt = campaign.starts_at ? Date.parse(campaign.starts_at) : Number.NaN;
  const endsAt = campaign.ends_at ? Date.parse(campaign.ends_at) : Number.NaN;
  if (Number.isFinite(startsAt) && startsAt > now) return "scheduled";
  if (Number.isFinite(endsAt) && endsAt <= now) return "expired";
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt)) return "inactive";
  if (!repeat) return "live";
  const next = nextShowing({ startsAt: campaign.starts_at, endsAt: campaign.ends_at, timezone: campaign.timezone, repeat }, new Date(now));
  return !next ? "expired" : next.getTime() > now ? "scheduled" : "live";
}

function mapRotation(row: PlaylistRow, now = Date.now()): ScreenRotation {
  const items = row.playlist_items
    .toSorted((left, right) => left.position - right.position)
    .flatMap((item): ScreenRotationItem[] => {
      const campaign = item.campaigns;
      if (!campaign) return [];
      const variants = campaign.campaign_variants ?? [];
      const kind = campaign.media_assets?.kind ?? "text";
      const pageCount = kind === "document" ? campaign.media_assets?.media_asset_pages?.length ?? 0 : 1;
      const durationSeconds = kind === "text"
        ? variants.length * campaign.display_duration_seconds
        : (campaign.media_duration_seconds ?? campaign.display_duration_seconds) * pageCount;
      const urgencyValue = campaign.urgency;
      const repeat = repeatFromRow(campaign);
      return [{
        id: item.id,
        campaignId: campaign.id,
        title: campaign.title,
        kind,
        urgency: urgencyValue === "important" || urgencyValue === "emergency" ? urgencyValue : "normal",
        state: rotationState(campaign, repeat, now),
        startsAt: campaign.starts_at,
        endsAt: campaign.ends_at,
        timezone: campaign.timezone,
        repeat,
        position: item.position,
        slideCount: kind === "text" ? variants.length : pageCount,
        durationSeconds,
        languages: variants.map((variant) => variant.language_name),
      }];
    });
  return summarizeRotation(row, items);
}

function summarizeRotation(row: Pick<PlaylistRow, "id" | "screen_id" | "name" | "updated_at">, items: ScreenRotationItem[]): ScreenRotation {
  const liveItems = items.filter((item) => item.state === "live");
  const winningUrgency = liveItems.reduce((highest, item) => Math.max(highest, item.urgency === "emergency" ? 100 : item.urgency === "important" ? 50 : 0), -1);
  const activeItems = liveItems.filter((item) => (item.urgency === "emergency" ? 100 : item.urgency === "important" ? 50 : 0) === winningUrgency);
  return {
    id: row.id,
    screenId: row.screen_id,
    name: row.name,
    updatedAt: row.updated_at,
    items,
    activeItems,
    slideCount: activeItems.reduce((total, item) => total + item.slideCount, 0),
    durationSeconds: activeItems.reduce((total, item) => total + item.durationSeconds, 0),
    nowPlaying: activeItems[0]?.title ?? null,
  };
}

export function demoRotation(demo: Awaited<ReturnType<typeof getDemo>>, screen: Screen) {
  const now = Date.now();
  const items = demo.playlist(screen.id).map(({ id, content, assetId }, index): ScreenRotationItem => {
    const asset = demo.assets.find((a) => a.id === assetId);
    const slideCount = asset ? asset.pageCount || 1 : content.copyBlocks.length;
    return {
      id, campaignId: id, title: content.title, urgency: content.urgency, timezone: content.timezone, repeat: content.repeat,
      startsAt: content.startsAt, endsAt: content.endsAt, kind: asset?.kind ?? "text",
      state: rotationState({ status: "published", starts_at: content.startsAt, ends_at: content.endsAt, timezone: content.timezone }, content.repeat, now),
      slideCount, durationSeconds: content.displayDurationSeconds * slideCount, position: index + 1,
      languages: content.copyBlocks.map((b) => b.languageName),
    };
  });
  return summarizeRotation({ id: screen.id, screen_id: screen.id, name: screen.name, updated_at: new Date(now).toISOString() }, items);
}

export async function getStudioScreenRotations(tenantId: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const demo = await getDemo();
    return { rotations: demo.screens.map((screen) => demoRotation(demo, screen)), error: null };
  }
  const { data, error } = await supabase.from("playlists").select(rotationSelect).eq("tenant_id", tenantId).eq("is_default", true);
  if (error) return { rotations: [] as ScreenRotation[], error: error.message };
  return { rotations: ((data ?? []) as unknown as PlaylistRow[]).map((row) => mapRotation(row)), error: null };
}

export async function getStudioScreenRotation(tenantId: string, screenId: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const demo = await getDemo();
    const screen = demo.screens.find((item) => item.id === screenId) ?? null;
    return { screen, rotation: screen ? demoRotation(demo, screen) : null, error: null };
  }

  const [{ data: screenRow, error: screenError }, { data: playlistRow, error: playlistError }] = await Promise.all([
    supabase.from("screens").select("*").eq("tenant_id", tenantId).eq("id", screenId).maybeSingle(),
    supabase.from("playlists").select(rotationSelect).eq("tenant_id", tenantId).eq("screen_id", screenId).eq("is_default", true).maybeSingle(),
  ]);
  const error = screenError?.message ?? playlistError?.message ?? null;
  const screen = screenRow ? screenFromRow(screenRow) : null;
  return { screen, rotation: playlistRow ? mapRotation(playlistRow as unknown as PlaylistRow) : null, error };
}
