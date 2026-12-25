import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActivePlayerPayload, PlaybackItem } from "@/lib/playback";
import { createHash } from "node:crypto";
import { showsUntil } from "@/lib/campaign-schedule";
import { getDemo } from "@/lib/demo-session";
import { demoRotation } from "@/lib/screen-rotation";
import { authorizedPlayback } from "@/lib/player-access";

export type { ActivePlayerPayload } from "@/lib/playback";

export async function getPlaybackConfigForScreen(screenId: string, heartbeat = false): Promise<ActivePlayerPayload | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const demo = await getDemo();
    const screen = demo.screens.find((s) => s.id === screenId);
    if (!screen) return null;
    const rotation = demoRotation(demo, screen);
    const now = new Date();
    const toItem = ({ id }: { id: string }): PlaybackItem => {
      const { content, assetId } = demo.campaigns.find((c) => c.id === id)!;
      const { title, urgency, displayDurationSeconds, startsAt, endsAt } = content;
      const asset = demo.assets.find((a) => a.id === assetId);
      return {
        id, campaignId: id, title, urgency, displayDurationSeconds, startsAt: startsAt!, endsAt: endsAt!, showsUntil: showsUntil(content, now),
        variants: content.copyBlocks.map((block) => ({ ...block, id: `${id}:${block.languageCode}`, displayDurationSeconds })),
        media: asset ? {
          id: asset.id, title: asset.title, kind: asset.kind, mimeType: asset.mimeType, storagePath: asset.storagePath,
          url: asset.pageCount ? null : asset.previewUrl,
          pages: asset.pagePaths.map((url, index) => ({ pageNumber: index + 1, storagePath: url, url, width: 1280, height: 720 })),
        } : null,
      };
    };
    const items = rotation.activeItems.map(toItem);
    const nextItems = rotation.items.filter((item) => item.state === "live" && !rotation.activeItems.includes(item)).map(toItem);
    const configVersion = createHash("sha256").update(JSON.stringify(items)).digest("hex");
    return { screen, configVersion, serverTime: now.toISOString(), playlist: { id: screenId, name: screen.name, items, nextItems } };
  }
  const access = await authorizedPlayback(supabase, screenId, heartbeat);
  if (!access) return null;
  const { payload, preview } = access;
  const withUrls = (item: PlaybackItem): PlaybackItem => {
    if (!item.media) return { ...item, media: null };
    // The file's id makes a new address when a campaign's file is replaced.
    const url = `/api/player/${encodeURIComponent(screenId)}/media?campaignId=${encodeURIComponent(item.campaignId)}&file=${encodeURIComponent(item.media.id)}`;
    return { ...item, media: {
      ...item.media,
      url: item.media.kind === "document" ? null : url,
      pages: (item.media.pages ?? []).map((page) => ({ ...page, url: `${url}&page=${page.pageNumber}` })),
    } };
  };
  return {
    ...payload,
    serverTime: new Date().toISOString(),
    screenPreview: preview,
    playlist: payload.playlist ? {
      ...payload.playlist,
      items: payload.playlist.items.map(withUrls),
      nextItems: (payload.playlist.nextItems ?? []).map(withUrls),
    } : null,
  };
}
