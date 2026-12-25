import { NextResponse } from "next/server";
import { parseCampaignContent } from "@/lib/campaign-content";
import { repeatArguments } from "@/lib/campaign-schedule";
import { deleteDemoCampaign, saveDemoCampaign } from "@/lib/demo-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type SaveDraftRequest = { content?: unknown; screenIds?: unknown };

export async function PATCH(request: Request, { params }: { params: Promise<{ campaignId: string }> }) {
  try {
    const supabase = await createSupabaseServerClient();
    const [{ campaignId }, body] = await Promise.all([params, request.json() as Promise<SaveDraftRequest>]);
    if (!supabase) return saveDemoCampaign({ id: campaignId, status: "draft", content: parseCampaignContent(body.content), screenIds: body.screenIds });
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return NextResponse.json({ error: "Sign in before saving a campaign draft." }, { status: 401 });
    if (!body || !Array.isArray(body.screenIds) || !body.screenIds.every((id) => typeof id === "string")) return NextResponse.json({ error: "Review the selected target screens." }, { status: 400 });

    const content = parseCampaignContent(body.content);
    const { data, error } = await supabase.rpc("save_campaign_draft", {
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
      const isPermissionError = error.message.includes("not authorized") || error.message.includes("Only draft campaigns");
      return NextResponse.json({ error: isPermissionError ? "Only editable draft campaigns can be saved without publishing." : "The campaign draft could not be saved." }, { status: isPermissionError ? 403 : 422 });
    }

    return NextResponse.json({ campaignId: data, status: "draft" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save campaign draft.";
    return NextResponse.json({ error: message.includes("invalid") || message.includes("exceeds") || message.includes("copy block") ? "Review the campaign fields before saving." : "Unable to save campaign draft." }, { status: 400 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return deleteDemoCampaign(campaignId);
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return NextResponse.json({ error: "Sign in before deleting a campaign." }, { status: 401 });

  // RLS lets only owners and admins delete. Copy, targets and playlist entries cascade.
  const { data, error } = await supabase.from("campaigns").delete().eq("id", campaignId).select("id").maybeSingle();
  if (error) {
    console.error("Campaign deletion failed", { code: error.code, message: error.message });
    return NextResponse.json({ error: "The campaign could not be deleted. Try again." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "This campaign no longer exists, or your role cannot delete it." }, { status: 404 });

  return NextResponse.json({ campaignId: data.id });
}
