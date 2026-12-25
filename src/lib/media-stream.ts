import "server-only";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

type StreamMediaInput = {
  request: Request;
  supabase: SupabaseClient;
  tenantId: string;
  storagePath: unknown;
  mimeType: string;
  cacheControl: string;
};

/** Sends a private file through this server, so viewers never see where it is stored. */
export async function streamMedia({ request, supabase, tenantId, storagePath, mimeType, cacheControl }: StreamMediaInput) {
  // Signing can use a privileged client. Never trust an arbitrary path from editable metadata.
  if (typeof storagePath !== "string" || !storagePath.startsWith(`${tenantId}/`)
    || !storagePath.split("/").every((part) => /^[a-zA-Z0-9._-]+$/.test(part) && part !== "." && part !== "..")) {
    return NextResponse.json({ error: "Active media not found." }, { status: 404 });
  }

  const { data: signedData, error: signedError } = await supabase.storage.from("campaign-media").createSignedUrl(storagePath, 60);
  if (signedError || !signedData?.signedUrl) return NextResponse.json({ error: "Player media could not be authorized." }, { status: 502 });

  const range = request.headers.get("range");
  const upstream = await fetch(signedData.signedUrl, { headers: range ? { Range: range } : undefined });
  if (!upstream.ok || !upstream.body) return NextResponse.json({ error: "Player media could not be loaded." }, { status: 502 });

  const headers = new Headers({
    "Accept-Ranges": upstream.headers.get("accept-ranges") ?? "bytes",
    "Cache-Control": cacheControl,
    "Content-Type": upstream.headers.get("content-type") ?? mimeType,
    "X-Content-Type-Options": "nosniff",
  });
  for (const name of ["content-length", "content-range"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }

  return new Response(upstream.body, { status: upstream.status, headers });
}
