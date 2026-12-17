import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { reorderDemo } from "@/lib/demo-session";

type ReorderRequest = { itemIds?: unknown };

export async function PATCH(request: Request, { params }: { params: Promise<{ playlistId: string }> }) {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return reorderDemo((await params).playlistId, (await request.json()).itemIds);

    const [{ playlistId }, body, { data: authData, error: authError }] = await Promise.all([
      params,
      request.json() as Promise<ReorderRequest>,
      supabase.auth.getUser(),
    ]);
    if (authError || !authData.user) return NextResponse.json({ error: "Sign in before changing campaign order." }, { status: 401 });
    if (!body || !Array.isArray(body.itemIds) || !body.itemIds.every((id) => typeof id === "string")) {
      return NextResponse.json({ error: "Campaign order is invalid." }, { status: 400 });
    }

    const { error } = await supabase.rpc("reorder_playlist_items", {
      target_playlist_id: playlistId,
      ordered_item_ids: body.itemIds,
    });
    if (error) {
      const forbidden = error.message.includes("Not authorized");
      return NextResponse.json({ error: forbidden ? "You do not have permission to change this campaign order." : "Campaign order could not be saved. Refresh and try again." }, { status: forbidden ? 403 : 409 });
    }

    return NextResponse.json({ itemIds: body.itemIds });
  } catch {
    return NextResponse.json({ error: "Campaign order could not be saved." }, { status: 400 });
  }
}
