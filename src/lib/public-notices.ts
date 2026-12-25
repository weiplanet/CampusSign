import "server-only";
import { cache } from "react";
import { campaignDisplayState } from "@/lib/campaign-display";
import { getDemo } from "@/lib/demo-session";
import { validPhoneSlug, type PhoneMedia, type PhonePage } from "@/lib/phone-notices";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";
import { validLogo } from "@/lib/workspace-settings";

type StoredMedia = Pick<PhoneMedia, "title" | "kind"> & { key: string; pages: { page: number; width: number; height: number }[] };

function mediaWithUrls(slug: string, { key, title, kind, pages }: StoredMedia): PhoneMedia {
  const url = `/s/${slug}/media/${key}`;
  return {
    title, kind,
    url: kind === "document" ? null : url,
    smallUrl: kind === "image" ? `${url}?size=small` : null,
    pages: pages.map(({ page, width, height }) => ({ url: `${url}?page=${page}`, smallUrl: `${url}?page=${page}&size=small`, width, height })),
  };
}

/** Everything returned here is shown to anyone with the link. */
export const getPhonePage = cache(async (slug: string): Promise<{ page: PhonePage | null; failed: boolean }> => {
  if (!validPhoneSlug(slug)) return { page: null, failed: false };
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const [{ settings }, { screens, playlist, assets }] = await Promise.all([getWorkspace(), getDemo()]);
    const screen = screens.find((item) => item.phoneSlug === slug);
    if (!screen) return { page: null, failed: false };
    const now = new Date();
    const rank = { emergency: 0, important: 1, normal: 2 };
    const notices = playlist(screen.id)
      .filter(({ status, content }) => campaignDisplayState({ status, startsAt: content.startsAt, endsAt: content.endsAt }, now).key === "live")
      .sort((a, b) => rank[a.content.urgency] - rank[b.content.urgency])
      .map(({ content, assetId }) => {
        const asset = assets.find((item) => item.id === assetId);
        const media: PhoneMedia | null = asset ? {
          title: content.title, kind: asset.kind,
          url: asset.kind === "document" ? null : asset.storagePath,
          smallUrl: asset.kind === "image" ? asset.storagePath : null,
          pages: asset.pagePaths.map((url) => ({ url, smallUrl: url, width: 1280, height: 720 })),
        } : null;
        return { urgency: content.urgency, variants: content.copyBlocks, media };
      });
    return { page: { school: screen.campus, logo: settings.logo, defaultLanguageCode: settings.defaultLanguageCode, notices }, failed: false };
  }

  const { data, error } = await supabase.rpc("phone_notices", { link_name: slug });
  if (error) {
    console.error("Phone notices failed to load", { code: error.code, message: error.message });
    return { page: null, failed: true };
  }
  if (!data) return { page: null, failed: false };
  const page = data as PhonePage;
  const notices = page.notices.map((notice) => {
    const stored = notice.media as StoredMedia | null | undefined;
    return { ...notice, media: stored ? mediaWithUrls(slug, stored) : null };
  });
  return { page: { ...page, notices, logo: validLogo(page.logo) ? page.logo : null }, failed: false };
});
