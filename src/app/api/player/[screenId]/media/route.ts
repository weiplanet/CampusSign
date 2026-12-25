import { NextResponse } from "next/server";
import { streamMedia } from "@/lib/media-stream";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { authorizedPlayback } from "@/lib/player-access";

export async function GET(request: Request, { params }: { params: Promise<{ screenId: string }> }) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Player media is not configured." }, { status: 503 });

  const { screenId } = await params;
  const requestedCampaignId = new URL(request.url).searchParams.get("campaignId");
  const requestedPage = Number(new URL(request.url).searchParams.get("page"));
  const access = await authorizedPlayback(supabase, screenId);
  if (!access) return NextResponse.json({ error: "Screen access unavailable." }, { status: 401 });
  const { payload } = access;
  // A TV also stores the files it may need next, in case it loses its connection.
  const campaign = [...payload.playlist?.items ?? [], ...payload.playlist?.nextItems ?? []].find((item) => item.campaignId === requestedCampaignId);
  const page = campaign?.media?.kind === "document" && Number.isInteger(requestedPage)
    ? campaign.media.pages?.find((item) => item.pageNumber === requestedPage)
    : null;
  const storagePath = page?.storagePath ?? (campaign?.media?.kind === "document" ? null : campaign?.media?.storagePath);
  if (!campaign) return NextResponse.json({ error: "Active media not found." }, { status: 404 });

  return streamMedia({
    request, supabase: access.supabase, tenantId: access.tenantId, storagePath,
    mimeType: page ? "image/png" : String(campaign.media?.mimeType ?? "application/octet-stream"),
    cacheControl: "private, no-store",
  });
}
