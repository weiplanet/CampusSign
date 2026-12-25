import "server-only";
import type { CampaignContent, SupportedLanguageCode } from "@/lib/campaign-content";
import { repeatFromRow, type CampaignSchedule } from "@/lib/campaign-schedule";
import type { Screen } from "@/lib/demo-data";
import { getDemo } from "@/lib/demo-session";
import { parseNoticeTemplate, type NoticeTemplate } from "@/lib/notice-templates";
import { screenFromRow } from "@/lib/screen-status";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AppRole = "owner" | "admin" | "editor" | "viewer";

export type CampaignSummary = CampaignSchedule & {
  id: string;
  title: string;
  urgency: "normal" | "important" | "emergency";
  status: "draft" | "approved" | "published" | "expired";
  createdAt: string;
  targetCount: number;
  targetScreenIds: string[];
  languageCount: number;
  firstScreenId: string | null;
  isMedia: boolean;
};

type CampaignRow = {
  id: string;
  title: string;
  urgency: string;
  status: CampaignSummary["status"];
  starts_at: string | null;
  ends_at: string | null;
  timezone: string;
  repeat_days: number[] | null;
  repeat_from: string | null;
  repeat_until: string | null;
  created_at: string;
  updated_at: string;
  media_asset_id: string | null;
};

export type CampaignDetail = {
  id: string;
  status: CampaignSummary["status"];
  content: CampaignContent;
  selectedScreenIds: string[];
  screens: Screen[];
  canEdit: boolean;
  canPublish: boolean;
  canManageUsers: boolean;
};



export async function getStudioCampaigns(tenantId: string, limit = 8) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { campaigns: (await getDemo()).summaries.slice(0, limit), error: null };

  const { data, error } = await supabase
    .from("campaigns")
    .select("id,title,urgency,status,starts_at,ends_at,timezone,repeat_days,repeat_from,repeat_until,created_at,updated_at,media_asset_id")
    .eq("tenant_id", tenantId)
    .order("updated_at", { ascending: false })
    .limit(limit);

  if (error) {
    const diagnostic = [error.code, error.message, error.details, error.hint].filter(Boolean).join(" · ");
    console.error(`Studio campaign query failed: ${diagnostic}`);
    return { campaigns: [] as CampaignSummary[], error: process.env.NODE_ENV === "development" ? diagnostic : "Campaigns could not be loaded. Refresh the page to try again." };
  }

  const rows = (data ?? []) as unknown as CampaignRow[];
  if (!rows.length) return { campaigns: [] as CampaignSummary[], error: null };

  const campaignIds = rows.map((row) => row.id);
  const [{ data: targets, error: targetError }, { data: variants, error: variantError }] = await Promise.all([
    supabase.from("campaign_targets").select("campaign_id,screen_id").in("campaign_id", campaignIds),
    supabase.from("campaign_variants").select("campaign_id,language_code").in("campaign_id", campaignIds),
  ]);

  if (targetError) console.warn("Studio campaign targets could not be loaded", { code: targetError.code, message: targetError.message });
  if (variantError) console.warn("Studio campaign variants could not be loaded", { code: variantError.code, message: variantError.message });

  const targetsByCampaign = new Map<string, string[]>();
  for (const target of targets ?? []) {
    const current = targetsByCampaign.get(target.campaign_id) ?? [];
    current.push(target.screen_id);
    targetsByCampaign.set(target.campaign_id, current);
  }

  const languageCountByCampaign = new Map<string, number>();
  for (const variant of variants ?? []) languageCountByCampaign.set(variant.campaign_id, (languageCountByCampaign.get(variant.campaign_id) ?? 0) + 1);

  const campaigns = rows.map((row) => {
    const urgency = row.urgency;
    const screenIds = targetsByCampaign.get(row.id) ?? [];
    return {
      id: row.id,
      title: row.title,
      urgency: urgency === "important" || urgency === "emergency" ? urgency : "normal",
      status: row.status,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      timezone: row.timezone,
      repeat: repeatFromRow(row),
      createdAt: row.created_at,
      targetCount: screenIds.length,
      targetScreenIds: screenIds,
      languageCount: languageCountByCampaign.get(row.id) ?? 0,
      firstScreenId: screenIds[0] ?? null,
      isMedia: Boolean(row.media_asset_id),
    } satisfies CampaignSummary;
  });

  return { campaigns, error: null };
}

export async function getNoticeTemplates(tenantId: string): Promise<{ templates: NoticeTemplate[]; error: string | null }> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { templates: (await getDemo()).templates, error: null };

  const { data, error } = await supabase.from("notice_templates").select("id,name,urgency,display_duration_seconds,copy_blocks").eq("tenant_id", tenantId).order("name");
  if (error) {
    console.error("Notice templates failed to load", { code: error.code, message: error.message });
    return { templates: [], error: error.code === "PGRST205" ? "Apply the notice templates migration in Supabase to use templates." : "Refresh the page to try again." };
  }
  const templates = data.flatMap((row) => {
    try {
      return [{ ...parseNoticeTemplate({ name: row.name, urgency: row.urgency, displayDurationSeconds: row.display_duration_seconds, copyBlocks: row.copy_blocks }), id: row.id as string }];
    } catch (issue) {
      console.error("Notice template skipped", { id: row.id, message: issue instanceof Error ? issue.message : String(issue) });
      return [];
    }
  });
  return { templates, error: null };
}

export async function getStudioScreens(tenantId: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { screens: (await getDemo()).screens, error: null };

  const { data, error } = await supabase.from("screens").select("*").eq("tenant_id", tenantId).order("campus").order("name");
  if (error) return { screens: [] as Screen[], error: error.message };
  return {
    screens: (data ?? []).map(screenFromRow),
    error: null,
  };
}

export async function getCampaignDetail(tenantId: string, campaignId: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const { campaigns, screens } = await getDemo();
    const entry = campaigns.find((c) => c.id === campaignId && !c.assetId);
    const campaign: CampaignDetail | null = entry ? {
      id: entry.id, status: entry.status, content: entry.content, selectedScreenIds: entry.screenIds,
      screens, canEdit: true, canPublish: true, canManageUsers: false,
    } : null;
    return { campaign, error: null };
  }

  const [{ data: authData }, { data: row, error: campaignError }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("campaigns").select("id,tenant_id,title,urgency,timezone,display_duration_seconds,status,starts_at,ends_at,repeat_days,repeat_from,repeat_until").eq("tenant_id", tenantId).eq("id", campaignId).maybeSingle(),
  ]);
  if (campaignError) return { campaign: null as CampaignDetail | null, error: campaignError.message };
  if (!row) return { campaign: null as CampaignDetail | null, error: null };

  const [{ data: variants, error: variantsError }, { data: targets, error: targetsError }, { screens, error: screensError }, { data: membership }] = await Promise.all([
    supabase.from("campaign_variants").select("language_code,language_name,headline,body").eq("campaign_id", campaignId).order("language_code"),
    supabase.from("campaign_targets").select("screen_id").eq("campaign_id", campaignId),
    getStudioScreens(tenantId),
    authData.user ? supabase.from("tenant_memberships").select("role").eq("tenant_id", tenantId).eq("user_id", authData.user.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const relatedError = variantsError?.message ?? targetsError?.message ?? screensError;
  if (relatedError) return { campaign: null as CampaignDetail | null, error: relatedError };

  const content: CampaignContent = {
    title: row.title,
    urgency: row.urgency === "important" || row.urgency === "emergency" ? row.urgency : "normal",
    timezone: row.timezone,
    displayDurationSeconds: row.display_duration_seconds,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    repeat: repeatFromRow(row),
    copyBlocks: (variants ?? []).map((variant) => ({
      languageCode: variant.language_code as SupportedLanguageCode,
      languageName: variant.language_name,
      headline: variant.headline,
      body: variant.body,
    })),
  };

  return {
    campaign: {
      id: row.id,
      status: row.status as CampaignSummary["status"],
      content,
      selectedScreenIds: (targets ?? []).map((target) => target.screen_id),
      screens,
      canEdit: membership?.role === "owner" || membership?.role === "admin" || membership?.role === "editor",
      canPublish: membership?.role === "owner" || membership?.role === "admin",
      canManageUsers: membership?.role === "owner" || membership?.role === "admin",
    } satisfies CampaignDetail,
    error: null,
  };
}
