import { NextResponse } from "next/server";
import { takeDownDemoCampaign } from "@/lib/demo-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(_request: Request, { params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return takeDownDemoCampaign(campaignId);
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return NextResponse.json({ error: "Sign in before taking down a campaign." }, { status: 401 });

  // Back to a draft, so putting it on screens again needs a new approval.
  // RLS lets only owners and admins change a published campaign.
  const { data, error } = await supabase
    .from("campaigns")
    .update({ status: "draft", approved_by: null, approved_at: null, published_at: null, updated_at: new Date().toISOString() })
    .eq("id", campaignId)
    .eq("status", "published")
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Campaign take down failed", { code: error.code, message: error.message });
    return NextResponse.json({ error: "The campaign could not be taken down. Try again." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "This campaign is no longer published, or your role cannot take it down. Refresh and try again." }, { status: 409 });

  return NextResponse.json({ campaignId: data.id, status: "draft" });
}
