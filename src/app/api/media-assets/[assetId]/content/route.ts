import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request, { params }: { params: Promise<{ assetId: string }> }) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Media storage is not configured." }, { status: 503 });

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return NextResponse.json({ error: "Sign in to preview media." }, { status: 401 });

  const { assetId } = await params;
  const { data: asset, error: assetError } = await supabase
    .from("media_assets")
    .select("storage_path,mime_type,size_bytes,kind")
    .eq("id", assetId)
    .maybeSingle();
  if (assetError || !asset) return NextResponse.json({ error: "Media asset not found." }, { status: 404 });

  const requestedPage = Number(new URL(request.url).searchParams.get("page"));
  let storagePath = asset.storage_path;
  let mimeType = asset.mime_type;
  if (asset.kind === "document") {
    if (!Number.isInteger(requestedPage) || requestedPage < 1) return NextResponse.json({ error: "Choose a valid PDF page." }, { status: 400 });
    const { data: page } = await supabase.from("media_asset_pages").select("storage_path").eq("asset_id", assetId).eq("page_number", requestedPage).maybeSingle();
    if (!page) return NextResponse.json({ error: "PDF page not found." }, { status: 404 });
    storagePath = page.storage_path;
    mimeType = "image/png";
  }

  const { data: signedData, error: storageError } = await supabase.storage.from("campaign-media").createSignedUrl(storagePath, 600);
  if (storageError || !signedData?.signedUrl) return NextResponse.json({ error: "Media file could not be authorized." }, { status: 502 });

  const range = request.headers.get("range");
  const upstream = await fetch(signedData.signedUrl, { headers: range ? { Range: range } : undefined });
  if (!upstream.ok || !upstream.body) return NextResponse.json({ error: "Media file could not be loaded." }, { status: 502 });

  const headers = new Headers({
    "Accept-Ranges": upstream.headers.get("accept-ranges") ?? "bytes",
    "Cache-Control": "private, max-age=300",
    "Content-Type": upstream.headers.get("content-type") ?? mimeType,
    "X-Content-Type-Options": "nosniff",
  });
  for (const name of ["content-length", "content-range"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }

  return new Response(upstream.body, { status: upstream.status, headers });
}
