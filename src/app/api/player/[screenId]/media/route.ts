import { NextResponse } from "next/server";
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
  const campaign = payload.playlist?.items?.find((item) => item.campaignId === requestedCampaignId);
  const page = campaign?.media?.kind === "document" && Number.isInteger(requestedPage)
    ? campaign.media.pages?.find((item) => item.pageNumber === requestedPage)
    : null;
  const storagePath = page?.storagePath ?? (campaign?.media?.kind === "document" ? null : campaign?.media?.storagePath);
  // Device signing uses a privileged client. Never trust an arbitrary path from editable metadata.
  if (!campaign || typeof storagePath !== "string" || !storagePath.startsWith(`${access.tenantId}/`)
    || !storagePath.split("/").every((part) => /^[a-zA-Z0-9._-]+$/.test(part) && part !== "." && part !== "..")) {
    return NextResponse.json({ error: "Active media not found." }, { status: 404 });
  }

  const { data: signedData, error: signedError } = await access.supabase.storage.from("campaign-media").createSignedUrl(storagePath, 60);
  if (signedError || !signedData?.signedUrl) return NextResponse.json({ error: "Player media could not be authorized." }, { status: 502 });

  const range = request.headers.get("range");
  const upstream = await fetch(signedData.signedUrl, { headers: range ? { Range: range } : undefined });
  if (!upstream.ok || !upstream.body) return NextResponse.json({ error: "Player media could not be loaded." }, { status: 502 });

  const headers = new Headers({
    "Accept-Ranges": upstream.headers.get("accept-ranges") ?? "bytes",
    "Cache-Control": "private, no-store",
    "Content-Type": upstream.headers.get("content-type") ?? (page ? "image/png" : String(campaign.media?.mimeType ?? "application/octet-stream")),
    "X-Content-Type-Options": "nosniff",
  });
  for (const name of ["content-length", "content-range"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }

  return new Response(upstream.body, { status: upstream.status, headers });
}
