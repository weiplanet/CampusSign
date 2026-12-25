import "server-only";
import { repeatFromRow, type WeeklyRepeat } from "@/lib/campaign-schedule";
import type { Screen } from "@/lib/demo-data";
import { getDemo } from "@/lib/demo-session";
import { screenFromRow } from "@/lib/screen-status";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type MediaAsset = {
  id: string;
  title: string;
  kind: "image" | "video" | "document";
  mimeType: "image/jpeg" | "image/png" | "video/mp4" | "application/pdf";
  storagePath: string;
  sizeBytes: number;
  createdAt: string;
  previewUrl: string | null;
  pageCount: number;
  pagePaths: string[];
  /** Where Studio loads each PDF page. Empty for other files. */
  pageUrls: string[];
  storageBytes: number;
  campaignCount: number;
  campaigns: { id: string; title: string }[];
};

export type EditableMediaCampaign = {
  id: string;
  status: "draft" | "approved" | "published" | "expired";
  assetId: string;
  title: string;
  urgency: "normal" | "important" | "emergency";
  timezone: string;
  startsAt: string;
  endsAt: string;
  repeat: WeeklyRepeat | null;
  displayDurationSeconds: number;
  screenIds: string[];
};

export async function getMediaLibraryData(tenantId: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const { assets, screens } = await getDemo();
    return {
      assets,
      screens,
      role: null as string | null,
      configured: false,
      error: null as string | null,
    };
  }

  const [{ data: authData }, { data: assetRows, error: assetError }, { data: screenRows, error: screenError }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("media_assets").select("id,title,kind,mime_type,storage_path,size_bytes,created_at,media_asset_pages(storage_path,size_bytes),campaigns(id,title)").eq("tenant_id", tenantId).order("created_at", { ascending: false }),
    supabase.from("screens").select("*").eq("tenant_id", tenantId).order("campus").order("name"),
  ]);

  if (assetError || screenError) {
    return {
      assets: [] as MediaAsset[],
      screens: [] as Screen[],
      role: null as string | null,
      configured: true,
      error: assetError?.message ?? screenError?.message ?? "Media library could not be loaded.",
    };
  }

  const { data: membership } = authData.user
    ? await supabase.from("tenant_memberships").select("role").eq("tenant_id", tenantId).eq("user_id", authData.user.id).maybeSingle()
    : { data: null };

  const assets = (assetRows ?? []).map((asset) => ({
      id: asset.id,
      title: asset.title,
      kind: asset.kind,
      mimeType: asset.mime_type,
      storagePath: asset.storage_path,
      sizeBytes: asset.size_bytes,
      createdAt: asset.created_at,
      previewUrl: asset.kind === "document" ? `/api/media-assets/${asset.id}/content?page=1` : `/api/media-assets/${asset.id}/content`,
      pageCount: asset.media_asset_pages?.length ?? 0,
      pagePaths: asset.media_asset_pages.map((page) => page.storage_path),
      storageBytes: asset.media_asset_pages.reduce((total, page) => total + page.size_bytes, asset.size_bytes),
      pageUrls: asset.media_asset_pages.map((_, index) => `/api/media-assets/${asset.id}/content?page=${index + 1}`),
      campaignCount: asset.campaigns.length,
      campaigns: asset.campaigns,
    }) as MediaAsset);

  return {
    assets,
    screens: (screenRows ?? []).map(screenFromRow),
    role: membership?.role ?? null,
    configured: true,
    error: null as string | null,
  };
}

export async function getEditableMediaCampaign(tenantId: string, campaignId: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const entry = (await getDemo()).campaigns.find((c) => c.id === campaignId);
    const campaign: EditableMediaCampaign | null = entry?.assetId && entry.content.startsAt && entry.content.endsAt ? {
      ...entry.content, startsAt: entry.content.startsAt, endsAt: entry.content.endsAt,
      id: entry.id, status: entry.status, assetId: entry.assetId, screenIds: entry.screenIds,
    } : null;
    return { campaign, error: null };
  }

  const { data, error } = await supabase
    .from("campaigns")
    .select("id,status,media_asset_id,starts_at,ends_at,repeat_days,repeat_from,repeat_until,media_duration_seconds,title,urgency,timezone,campaign_targets(screen_id)")
    .eq("tenant_id", tenantId)
    .eq("id", campaignId)
    .not("media_asset_id", "is", null)
    .maybeSingle();

  if (error) return { campaign: null as EditableMediaCampaign | null, error: error.message };
  if (!data?.media_asset_id || !data.starts_at || !data.ends_at) return { campaign: null as EditableMediaCampaign | null, error: null as string | null };

  const { title, urgency, timezone } = data;
  const normalizedUrgency: EditableMediaCampaign["urgency"] = urgency === "important" || urgency === "emergency" ? urgency : "normal";

  return {
    campaign: {
      id: data.id,
      status: data.status as EditableMediaCampaign["status"],
      assetId: data.media_asset_id,
      title: typeof title === "string" ? title : "Media campaign",
      urgency: normalizedUrgency,
      timezone: typeof timezone === "string" ? timezone : "America/Vancouver",
      startsAt: data.starts_at,
      endsAt: data.ends_at,
      repeat: repeatFromRow(data),
      displayDurationSeconds: data.media_duration_seconds ?? 12,
      screenIds: (data.campaign_targets ?? []).map((target) => target.screen_id),
    },
    error: null as string | null,
  };
}
