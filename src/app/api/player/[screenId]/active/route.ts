import { NextResponse } from "next/server";
import { getPlaybackConfigForScreen } from "@/lib/active-campaign";
export async function GET(_request: Request, { params }: { params: Promise<{ screenId: string }> }) {
  const { screenId } = await params;
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const payload = await getPlaybackConfigForScreen(screenId, true);
    if (!payload) {
      const configured = process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      return NextResponse.json({ error: "Screen access unavailable." }, { status: configured ? 401 : 404, headers });
    }
    return NextResponse.json(payload, { headers });
  } catch {
    return NextResponse.json({ error: "Playback temporarily unavailable." }, { status: 503, headers });
  }
}
