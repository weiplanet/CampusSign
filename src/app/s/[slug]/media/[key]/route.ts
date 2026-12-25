import { NextResponse } from "next/server";
import { streamMedia } from "@/lib/media-stream";
import { phoneCopy } from "@/lib/phone-image";
import { validPhoneSlug } from "@/lib/phone-notices";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const notFound = () => NextResponse.json({ error: "Active media not found." }, { status: 404 });

/** A file from a notice that is on this school's phone page right now. Public, like the page. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string; key: string }> }) {
  const { slug, key } = await params;
  const query = new URL(request.url).searchParams;
  const page = query.get("page");
  if (!validPhoneSlug(slug) || !/^[a-f0-9]{32}$/.test(key) || (page !== null && !/^[1-9]\d?$/.test(page))) return notFound();

  const supabase = createSupabaseAdminClient();
  if (!supabase) return NextResponse.json({ error: "Phone media is not configured." }, { status: 503 });
  const { data, error } = await supabase.rpc("phone_media_file", {
    link_name: slug, requested_key: key, requested_page: page === null ? null : Number(page),
  });
  if (error) {
    console.error("Phone media lookup failed", { code: error.code, message: error.message });
    return NextResponse.json({ error: "Phone media could not be loaded." }, { status: 502 });
  }
  if (!data) return notFound();

  const file = data as { tenantId: string; storagePath: string; mimeType: string };
  // Kept on the phone for an hour, so coming back to the page does not download it again.
  const cacheControl = "private, max-age=3600";
  if (query.get("size") === "small" && file.mimeType.startsWith("image/")) {
    try {
      const copy = await phoneCopy(file.storagePath, () => streamMedia({ request: new Request(request.url), supabase, ...file, cacheControl }));
      return new Response(copy, { headers: { "Cache-Control": cacheControl, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" } });
    } catch (issue) {
      // The full-size picture is slower, but students still see the notice.
      console.error("Phone picture could not be made smaller", { message: issue instanceof Error ? issue.message : String(issue) });
    }
  }
  return streamMedia({ request, supabase, ...file, cacheControl });
}
