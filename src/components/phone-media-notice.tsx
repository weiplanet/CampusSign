import Image from "next/image";
import type { PhoneMedia, PhoneNotice, phoneWords } from "@/lib/phone-notices";

type PhoneMediaNoticeProps = {
  media: PhoneMedia;
  urgency: PhoneNotice["urgency"];
  words: (typeof phoneWords)[keyof typeof phoneWords];
};

/** Tapping a picture opens it alone at full size, where a phone can zoom in on small print. */
function Picture({ url, smallUrl, alt, width, height }: { url: string; smallUrl: string; alt: string; width: number; height: number }) {
  return <a href={url} target="_blank" rel="noreferrer"><Image src={smallUrl} alt={alt} width={width} height={height} unoptimized /></a>;
}

export function PhoneMediaNotice({ media, urgency, words }: PhoneMediaNoticeProps) {
  const { title, url, smallUrl } = media;
  const [first, ...rest] = media.pages.map((page, index) => (
    <Picture key={page.url} {...page} alt={media.pages.length > 1 ? `${title} (${index + 1}/${media.pages.length})` : title} />
  ));

  return <article className={`phone-notice phone-notice--${urgency} phone-media`}>
    {urgency === "normal" || urgency === "standby" ? null : <strong className="phone-notice-label phone-media-label">{words[urgency]}</strong>}
    <h2 dir="auto">{title}</h2>
    {/* The size is a guess until the picture loads; CSS keeps its real shape. */}
    {url && smallUrl ? <Picture url={url} smallUrl={smallUrl} alt={title} width={1600} height={900} /> : null}
    {/* The time in the address makes iPhones show a first frame instead of a blank box. */}
    {media.kind === "video" && url ? <video src={`${url}#t=0.001`} controls playsInline preload="metadata" aria-label={title} /> : null}
    {first}
    {rest.length ? <details><summary>{words.pages} ({media.pages.length})</summary>{rest}</details> : null}
  </article>;
}
