import { NextResponse } from "next/server";
import { duplicateCampaignContent } from "@/lib/campaign-content";
import { repeatArguments } from "@/lib/campaign-schedule";
import { saveDemoCampaign } from "@/lib/demo-session";
import { getCampaignDetail } from "@/lib/studio-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";

export async function POST(_request: Request, { params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return NextResponse.json({ error: "Sign in before duplicating a campaign." }, { status: 401 });
  }

  const { tenantId } = await getWorkspace();
  const { campaign, error: loadError } = await getCampaignDetail(tenantId, campaignId);
  if (loadError) return NextResponse.json({ error: "The campaign could not be loaded. Try again." }, { status: 500 });
  // Media campaigns have no copy blocks. Their file can be scheduled again from the library.
  if (!campaign?.content.copyBlocks.length) return NextResponse.json({ error: "This announcement could not be found." }, { status: 404 });

  const content = duplicateCampaignContent(campaign.content);
  if (!supabase) return saveDemoCampaign({ status: "draft", content, screenIds: campaign.selectedScreenIds });

  const { data, error } = await supabase.rpc("create_manual_campaign", {
    target_tenant_id: tenantId,
    campaign_title: content.title,
    campaign_urgency: content.urgency,
    campaign_timezone: content.timezone,
    campaign_starts_at: content.startsAt,
    campaign_ends_at: content.endsAt,
    ...repeatArguments(content.repeat),
    display_seconds: content.displayDurationSeconds,
    copy_blocks: content.copyBlocks,
    target_screen_ids: campaign.selectedScreenIds,
  });
  if (error) {
    const isPermissionError = error.message.includes("Not authorized");
    return NextResponse.json({ error: isPermissionError ? "Your tenant role cannot create campaigns." : "The campaign could not be duplicated." }, { status: isPermissionError ? 403 : 422 });
  }

  return NextResponse.json({ campaignId: data });
}
