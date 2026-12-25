import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { saveDemoCampaign } from "@/lib/demo-session";
import { urgencies, type CampaignContent } from "@/lib/campaign-content";
import { repeatArguments, repeatProblem, type WeeklyRepeat } from "@/lib/campaign-schedule";

type MediaCampaignRequest = {
  campaignId?: unknown;
  tenantId?: unknown;
  assetId?: unknown;
  title?: unknown;
  urgency?: unknown;
  timezone?: unknown;
  startsAt?: unknown;
  endsAt?: unknown;
  repeat?: unknown;
  displayDurationSeconds?: unknown;
  screenIds?: unknown;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidTimezone(value: unknown): value is string {
  if (typeof value !== "string" || value.length < 1 || value.length > 80) return false;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as MediaCampaignRequest;
    if ((body.campaignId !== undefined && (typeof body.campaignId !== "string" || !UUID_PATTERN.test(body.campaignId)))
      || typeof body.tenantId !== "string" || !UUID_PATTERN.test(body.tenantId)
      || typeof body.assetId !== "string" || !UUID_PATTERN.test(body.assetId)
      || typeof body.title !== "string" || body.title.trim().length < 1 || body.title.length > 100
      || !isValidTimezone(body.timezone)
      || typeof body.startsAt !== "string" || Number.isNaN(Date.parse(body.startsAt))
      || typeof body.endsAt !== "string" || Number.isNaN(Date.parse(body.endsAt))
      || Date.parse(body.endsAt) <= Date.parse(body.startsAt)
      || repeatProblem(body.repeat ?? null)
      || typeof body.urgency !== "string" || !(urgencies as readonly string[]).includes(body.urgency)
      || !Number.isInteger(body.displayDurationSeconds) || Number(body.displayDurationSeconds) < 5 || Number(body.displayDurationSeconds) > 3600
      || !Array.isArray(body.screenIds) || !body.screenIds.length || !body.screenIds.every((id) => typeof id === "string" && UUID_PATTERN.test(id))) {
      return NextResponse.json({ error: "Review the campaign title, schedule, duration, and target screens." }, { status: 400 });
    }

    const repeat = (body.repeat ?? null) as WeeklyRepeat | null;
    const supabase = await createSupabaseServerClient();
    if (!supabase) return saveDemoCampaign({
      id: body.campaignId, assetId: body.assetId, screenIds: body.screenIds, status: "published",
      content: {
        title: body.title.trim(), urgency: body.urgency as CampaignContent["urgency"], timezone: body.timezone,
        startsAt: body.startsAt, endsAt: body.endsAt, repeat, displayDurationSeconds: Number(body.displayDurationSeconds), copyBlocks: [],
      },
    });
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return NextResponse.json({ error: "Sign in before scheduling media." }, { status: 401 });

    const campaignFields = {
      target_tenant_id: body.tenantId,
      target_media_asset_id: body.assetId,
      campaign_title: body.title.trim(),
      campaign_urgency: body.urgency,
      campaign_timezone: body.timezone,
      campaign_starts_at: body.startsAt,
      campaign_ends_at: body.endsAt,
      ...repeatArguments(repeat),
      display_seconds: body.displayDurationSeconds,
      target_screen_ids: body.screenIds,
    };
    const { data, error } = typeof body.campaignId === "string"
      ? await supabase.rpc("update_media_campaign", { target_campaign_id: body.campaignId, ...campaignFields })
      : await supabase.rpc("create_media_campaign", campaignFields);

    if (error) {
      const forbidden = error.message.includes("Only tenant owners") || error.message.includes("does not belong to tenant");
      const action = typeof body.campaignId === "string" ? "updated" : "scheduled";
      return NextResponse.json({ error: forbidden ? `Only tenant owners and admins can ${action === "updated" ? "update" : "schedule"} this media.` : `The media campaign could not be ${action}.` }, { status: forbidden ? 403 : 422 });
    }

    return NextResponse.json({ campaignId: data });
  } catch {
    return NextResponse.json({ error: "The media campaign request is invalid." }, { status: 400 });
  }
}
