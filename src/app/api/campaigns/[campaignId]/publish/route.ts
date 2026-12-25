import { NextResponse } from "next/server";
import { parseCampaignContent } from "@/lib/campaign-content";
import { repeatArguments } from "@/lib/campaign-schedule";
import { saveDemoCampaign } from "@/lib/demo-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type PublishRequest = { content?: unknown; screenIds?: unknown };

export async function PATCH(request: Request, { params }: { params: Promise<{ campaignId: string }> }) {
  try {
    const supabase = await createSupabaseServerClient();
    const [{ campaignId }, body] = await Promise.all([params, request.json() as Promise<PublishRequest>]);
    if (!supabase) return saveDemoCampaign({ id: campaignId, status: "published", content: parseCampaignContent(body.content), screenIds: body.screenIds });
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return NextResponse.json({ error: "Sign in before publishing a campaign." }, { status: 401 });
    if (!body || !Array.isArray(body.screenIds) || !body.screenIds.length || !body.screenIds.every((id) => typeof id === "string")) return NextResponse.json({ error: "Select at least one target screen." }, { status: 400 });

    const content = parseCampaignContent(body.content);
    if (!content.startsAt || !content.endsAt) return NextResponse.json({ error: "Set both campaign start and end times before publishing." }, { status: 400 });

    const { data, error } = await supabase.rpc("approve_and_publish_campaign", {
      target_campaign_id: campaignId,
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
      const isPermissionError = error.message.includes("Only tenant owners") || error.message.includes("Not authorized");
      return NextResponse.json({ error: isPermissionError ? "Only tenant owners and admins can publish campaigns." : "The campaign could not be published. Check its schedule and targets." }, { status: isPermissionError ? 403 : 422 });
    }

    return NextResponse.json({ campaignId: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to publish campaign.";
    return NextResponse.json({ error: message.includes("invalid") ? "Review the campaign fields before publishing." : "Unable to publish campaign." }, { status: 400 });
  }
}
