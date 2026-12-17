import type { MediaAsset } from "./media-data";
import type { SupabaseClient } from "@supabase/supabase-js";

// At most 30 rendered pages plus one original per file, below Storage's
// 1,000-object limit and small enough for a PostgREST id filter.
export const cleanupLimit = 30;

export async function deleteUnusedMedia(
  client: SupabaseClient,
  tenantId: string,
  assets: Pick<MediaAsset, "id" | "campaignCount" | "pagePaths">[],
) {
  if (!assets.length || assets.length > cleanupLimit || assets.some((asset) => asset.campaignCount !== 0)) {
    throw new Error("Select unused files only.");
  }

  // RLS requires owner/admin. The campaigns FK checks all references at
  // deletion time and rolls back the entire batch if any file is now used.
  const { data, error } = await client.from("media_assets").delete()
    .eq("tenant_id", tenantId)
    .in("id", assets.map((asset) => asset.id))
    .select("id,storage_path");
  if (error?.code === "23503") throw new Error("A selected file is now in use. No files were deleted.");
  if (error || !data.length) throw new Error("Could not delete these files. Check your access and refresh the library.");

  // PDF page records cascade on delete. Only clean up confirmed deletions;
  // Storage RLS also rejects paths that still belong to another asset.
  const pages = new Map(assets.map((asset) => [asset.id, asset.pagePaths]));
  const paths = data.flatMap(({ id, storage_path }) => [storage_path, ...(pages.get(id) ?? [])]);
  return { count: data.length, paths };
}

export async function removeMediaObjects(client: SupabaseClient, tenantId: string, paths: string[]) {
  const scoped = paths.filter((path) => path.startsWith(`${tenantId}/`));
  if (!scoped.length) return paths;
  try {
    const { data, error } = await client.storage.from("campaign-media").remove(scoped);
    if (error) return paths;
    const removed = new Set(data.map((object) => object.name));
    return paths.filter((path) => !removed.has(path));
  } catch {
    return paths;
  }
}
