import type { MediaAsset } from "./media-data";

export type MediaKindFilter = MediaAsset["kind"] | "all";

/** Ignores capitals and accents, so "ecole" finds "École". */
function plain(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Files whose title or campaigns contain every word, in any order. */
export function findMedia<Asset extends Pick<MediaAsset, "title" | "kind" | "campaigns">>(assets: Asset[], query: string, kind: MediaKindFilter): Asset[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return assets.filter((asset) => {
    if (kind !== "all" && asset.kind !== kind) return false;
    const text = plain([asset.title, ...asset.campaigns.map((campaign) => campaign.title)].join("\n"));
    return words.every((word) => text.includes(word));
  });
}
