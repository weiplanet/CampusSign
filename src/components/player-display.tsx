"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useFitText } from "@/components/use-fit-text";
import { languageDirection } from "@/lib/campaign-content";
import { buildPlaybackSlides, playbackSignature, withoutEndedItems, type ActivePlayerPayload, type PlaybackSlide } from "@/lib/playback";
import { forgetPlayback, savePlayback } from "@/lib/saved-playback";

type PlayerDisplayProps = {
  initialPayload: ActivePlayerPayload;
  screenId: string;
  mode?: "live" | "preview";
  backHref?: string;
  /** The payload is a saved copy, because the server could not be reached. */
  startOffline?: boolean;
};
type PlayerSlideProps = { outgoing?: boolean; offline?: boolean; slide: PlaybackSlide | undefined };
const PLAYER_TRANSITION_MS = 200;

function imageUrlForSlide(slide: PlaybackSlide | undefined): string | null {
  if (slide?.kind !== "media" || slide.campaign.media?.kind === "video") return null;
  return slide.page?.url ?? slide.campaign.media?.url ?? null;
}

const clockFormat = new Intl.DateTimeFormat("en-CA", { timeStyle: "short" });
const readClock = () => clockFormat.format(new Date());
function subscribeToClock(onTick: () => void) {
  const timer = window.setInterval(onTick, 1_000);
  return () => window.clearInterval(timer);
}

// The display's own local time. The server's clock may be in another timezone,
// so nothing is shown until the browser takes over.
function PlayerClock() {
  return <time>{useSyncExternalStore(subscribeToClock, readClock, () => "")}</time>;
}

function PlayerTextSlide({ className, outgoing, slide }: { className: string; outgoing: boolean; slide: Extract<PlaybackSlide, { kind: "text" }> }) {
  const { campaign, variant } = slide;
  const copyRef = useFitText<HTMLElement>(`${variant.headline}\n${variant.body}`);
  const language = { lang: variant.languageCode, dir: languageDirection(variant.languageCode) };

  return (
    <section ref={copyRef} className={`${className} player-campaign`} aria-hidden={outgoing || undefined} aria-live={outgoing ? undefined : "polite"}>
      <p className="player-priority">{campaign.urgency === "emergency" ? "Urgent campus notice" : "Campus notice"}</p>
      <h1 {...language}>{variant.headline}</h1>
      <p {...language}>{variant.body}</p>
      <span className="player-language">{variant.languageName}</span>
    </section>
  );
}

function PlayerSlide({ outgoing = false, offline = false, slide }: PlayerSlideProps) {
  const campaign = slide?.campaign;
  const className = `player-slide ${outgoing ? "player-slide--outgoing" : "player-slide--current"}`;

  if (slide?.kind === "media" && campaign && (slide.page?.url || campaign.media?.url)) {
    return (
      <section className={`${className} player-media`} aria-hidden={outgoing || undefined} aria-label={outgoing ? undefined : campaign.title}>
        {campaign.media?.kind === "video" && campaign.media.url
          ? <video src={campaign.media.url} autoPlay muted playsInline loop />
          : <Image src={slide.page?.url ?? campaign.media?.url ?? ""} alt={outgoing ? "" : slide.page ? `${campaign.media?.title}, page ${slide.page.pageNumber}` : campaign.media?.title ?? campaign.title} fill sizes="100vw" unoptimized priority={!outgoing} />}
      </section>
    );
  }

  if (slide?.kind === "media" && campaign?.media) {
    return <section className={`${className} player-empty`} aria-hidden={outgoing || undefined}><p className="eyebrow eyebrow--light">Media unavailable</p><h1>This campaign cannot load its file.</h1><p>The display will retry automatically.</p></section>;
  }

  if (slide?.kind === "text") return <PlayerTextSlide className={className} outgoing={outgoing} slide={slide} />;

  return (
    <section className={`${className} player-empty`} aria-hidden={outgoing || undefined}>
      <div className="player-emblem" aria-hidden="true"><span>C</span><i /><i /></div>
      <p className="eyebrow eyebrow--light">Display ready</p>
      <h1>Waiting for the next<br />campus announcement.</h1>
      <p>{offline ? "This screen has lost its connection. New notices will appear when it is back." : "This screen is connected and ready to receive an approved campaign."}</p>
    </section>
  );
}

export function PlayerDisplay({ initialPayload, screenId, mode = "live", backHref, startOffline = false }: PlayerDisplayProps) {
  const [payload, setPayload] = useState(initialPayload);
  const [slideIndex, setSlideIndex] = useState(0);
  const [outgoingSlide, setOutgoingSlide] = useState<PlaybackSlide | null>(null);
  // The server's time minus this page's steady clock. Null until the page has loaded.
  const serverClock = useRef<number | null>(null);
  const [connectionState, setConnectionState] = useState<"live" | "retrying">(startOffline ? "retrying" : "live");
  const slides = useMemo(() => buildPlaybackSlides(payload.playlist), [payload.playlist]);
  const slide = slides[slideIndex % Math.max(slides.length, 1)];
  const nextSlide = slides.length > 1 ? slides[(slideIndex + 1) % slides.length] : undefined;
  const nextImageUrl = imageUrlForSlide(nextSlide);
  const slideId = slide?.id;
  const slideDurationSeconds = slide?.durationSeconds;
  const campaign = slide?.campaign;
  const idle = !slides.length;

  useEffect(() => {
    if (mode === "preview") return;
    let active = true;
    async function refresh() {
      try {
        const response = await fetch(`/api/player/${screenId}/active`, { cache: "no-store" });
        if (active && (response.status === 401 || response.status === 403)) {
          await forgetPlayback();
          window.location.replace("/pair");
          return;
        }
        if (!response.ok) throw new Error("Player refresh failed");
        const nextPayload = (await response.json()) as ActivePlayerPayload;
        if (!active) return;
        if (nextPayload.serverTime) serverClock.current = Date.parse(nextPayload.serverTime) - performance.now();
        setPayload((current) => playbackSignature(current) === playbackSignature(nextPayload) ? current : nextPayload);
        setConnectionState("live");
        // Only a paired TV keeps a copy, never a preview on someone's computer.
        if (nextPayload.screenPreview === false) void savePlayback(nextPayload);
      } catch {
        if (active) setConnectionState("retrying");
      }
    }
    // When the last notice ends, ask what is next instead of waiting for the next check.
    if (idle) void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 5_000);
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [idle, mode, screenId]);

  // The server stops sending a notice when it ends. This covers a lost connection, and
  // the next successful refresh restores whatever should be showing.
  useEffect(() => {
    if (mode === "preview" || !initialPayload.serverTime) return;
    serverClock.current ??= Date.parse(initialPayload.serverTime) - performance.now();
    const timer = window.setInterval(() => {
      const serverNow = serverClock.current! + performance.now();
      setPayload((current) => withoutEndedItems(current, serverNow));
    }, 1_000);
    return () => window.clearInterval(timer);
  }, [mode, initialPayload.serverTime]);

  useEffect(() => {
    if (!slideId || !slideDurationSeconds || slides.length < 2) return;
    const timer = window.setTimeout(() => {
      setOutgoingSlide(slide);
      setSlideIndex((current) => (current + 1) % slides.length);
    }, slideDurationSeconds * 1_000);
    return () => window.clearTimeout(timer);
  }, [slide, slideDurationSeconds, slideId, slides.length]);

  useEffect(() => {
    if (!outgoingSlide) return;
    const timer = window.setTimeout(() => setOutgoingSlide(null), PLAYER_TRANSITION_MS);
    return () => window.clearTimeout(timer);
  }, [outgoingSlide]);

  useEffect(() => {
    if (!nextImageUrl) return;
    const image = new window.Image();
    image.decoding = "async";
    image.src = nextImageUrl;
  }, [nextImageUrl]);

  return (
    <main className={`player-shell ${campaign ? `player-shell--${campaign.urgency}` : ""}${mode === "preview" ? " player-shell--preview" : ""}`}>
      <div className="player-topline"><span className={connectionState === "retrying" ? "is-retrying" : ""}><i /> {mode === "preview" ? "Campaign preview" : connectionState === "retrying" ? "Reconnecting" : payload.screenPreview ? "Screen preview" : "CampusSign display"}</span><span>{payload.screen.campus} · {payload.screen.name}</span></div>
      <div className="player-stage">
        {outgoingSlide ? <PlayerSlide key={outgoingSlide.id} outgoing slide={outgoingSlide} /> : null}
        <PlayerSlide key={slide?.id ?? "empty"} offline={connectionState === "retrying"} slide={slide} />
      </div>
      <div className="player-footer"><span>{payload.screen.location}</span><PlayerClock /><span aria-live="polite">{mode === "preview" ? backHref ? <Link href={backHref}>Return to campaign</Link> : "Campaign preview" : connectionState === "retrying" && slide ? "Keeping last approved message" : slide ? "Published playlist" : "Standing by"}</span></div>
    </main>
  );
}
