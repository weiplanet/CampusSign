import { NextResponse } from "next/server";
import { parseCampaignContent } from "@/lib/campaign-content";
import { repeatArguments } from "@/lib/campaign-schedule";
import { saveDemoCampaign } from "@/lib/demo-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type CreateCampaignRequest = { content?: unknown; screenIds?: unknown; tenantId?: unknown };

export async function POST(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const body = (await request.json()) as CreateCampaignRequest;
    if (!supabase) return saveDemoCampaign({ status: "draft", content: parseCampaignContent(body.content), screenIds: body.screenIds });
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return NextResponse.json({ error: "Sign in before creating a campaign." }, { status: 401 });
    if (!body || typeof body.tenantId !== "string" || !Array.isArray(body.screenIds) || !body.screenIds.every((id) => typeof id === "string")) return NextResponse.json({ error: "Review the selected target screens." }, { status: 400 });

    const content = parseCampaignContent(body.content);
    const { data, error } = await supabase.rpc("create_manual_campaign", {
      target_tenant_id: body.tenantId,
      campaign_title: content.title,
      campaign_urgency: content.urgency,
      campaign_timezone: content.timezone,
      campaign_starts_at: content.startsAt,
      campaign_ends_at: content.endsAt,
      ...repeatArguments(content.repeat),
      display_seconds: content.displayDurationSeconds,
      copy_blocks: content.copyBlocks,
      target_screen_ids: body.screenIds,
    });
    if (error) {
      const isPermissionError = error.message.includes("Not authorized");
      return NextResponse.json({ error: isPermissionError ? "Your tenant role cannot create campaigns." : "The campaign could not be created. Check its copy and target screens." }, { status: isPermissionError ? 403 : 422 });
    }

    return NextResponse.json({ campaignId: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create campaign.";
    return NextResponse.json({ error: message.includes("invalid") || message.includes("exceeds") || message.includes("copy block") ? "Review the campaign fields before saving." : "Unable to create campaign." }, { status: 400 });
  }
}
