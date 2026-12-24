import "server-only";
import { cache } from "react";
import { campaignDisplayState } from "@/lib/campaign-display";
import { getDemo } from "@/lib/demo-session";
import { validPhoneSlug, type PhonePage } from "@/lib/phone-notices";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";
import { validLogo } from "@/lib/workspace-settings";

/** Everything returned here is shown to anyone with the link. */
export const getPhonePage = cache(async (slug: string): Promise<{ page: PhonePage | null; failed: boolean }> => {
  if (!validPhoneSlug(slug)) return { page: null, failed: false };
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const [{ settings }, { screens, playlist }] = await Promise.all([getWorkspace(), getDemo()]);
    const screen = screens.find((item) => item.phoneSlug === slug);
    if (!screen) return { page: null, failed: false };
    const now = new Date();
    const rank = { emergency: 0, important: 1, normal: 2 };
    const notices = playlist(screen.id)
      .filter(({ status, content, assetId }) => !assetId && campaignDisplayState({ status, startsAt: content.startsAt, endsAt: content.endsAt }, now).key === "live")
      .sort((a, b) => rank[a.content.urgency] - rank[b.content.urgency])
      .map(({ content }) => ({ urgency: content.urgency, variants: content.copyBlocks }));
    return { page: { school: screen.campus, logo: settings.logo, defaultLanguageCode: settings.defaultLanguageCode, notices }, failed: false };
  }

  const { data, error } = await supabase.rpc("phone_notices", { link_name: slug });
  if (error) {
    console.error("Phone notices failed to load", { code: error.code, message: error.message });
    return { page: null, failed: true };
  }
  const page = data as PhonePage | null;
  return { page: page && { ...page, logo: validLogo(page.logo) ? page.logo : null }, failed: false };
});
