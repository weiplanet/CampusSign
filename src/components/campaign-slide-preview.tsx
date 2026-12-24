"use client";

import { useState } from "react";
import { useFitText } from "@/components/use-fit-text";
import { languageDirection, type CampaignContent } from "@/lib/campaign-content";
import type { Screen } from "@/lib/demo-data";

type CampaignSlidePreviewProps = {
  content: CampaignContent;
  /** Screens the campaign is currently aimed at, used to pick the default shape. */
  targetScreens: Screen[];
};

// The frame reproduces the player's own proportions, so a headline that wraps to
// five lines here wraps to five lines on the wall. Type is sized in cqw against
// the frame for that reason, not in pixels.
export function CampaignSlidePreview({ content, targetScreens }: CampaignSlidePreviewProps) {
  const targetedPortrait = targetScreens.some((screen) => screen.orientation === "portrait");
  const targetedLandscape = targetScreens.some((screen) => screen.orientation === "landscape");
  const [orientation, setOrientation] = useState<Screen["orientation"] | null>(null);
  const [languageCode, setLanguageCode] = useState<string | null>(null);

  const shape = orientation ?? (targetedPortrait && !targetedLandscape ? "portrait" : "landscape");
  const block = content.copyBlocks.find((candidate) => candidate.languageCode === languageCode) ?? content.copyBlocks[0];
  const headline = block?.headline.trim();
  const body = block?.body.trim();
  const copyRef = useFitText<HTMLDivElement>(`${headline ?? ""}\n${body ?? ""}`);
  const language = block ? { lang: block.languageCode, dir: languageDirection(block.languageCode) } : {};

  return (
    <section className="slide-preview" aria-labelledby="slide-preview-title">
      <div className="slide-preview-heading">
        <h2 id="slide-preview-title">On the screen</h2>
        <div className="slide-preview-shape" role="group" aria-label="Preview shape">
          <button type="button" className={shape === "landscape" ? "is-active" : undefined} aria-pressed={shape === "landscape"} onClick={() => setOrientation("landscape")}>Landscape</button>
          <button type="button" className={shape === "portrait" ? "is-active" : undefined} aria-pressed={shape === "portrait"} onClick={() => setOrientation("portrait")}>Portrait</button>
        </div>
      </div>

      {content.copyBlocks.length > 1 ? (
        <div className="slide-preview-languages" role="group" aria-label="Preview language">
          {content.copyBlocks.map((candidate) => (
            <button
              key={candidate.languageCode}
              type="button"
              className={candidate.languageCode === block?.languageCode ? "is-active" : undefined}
              aria-pressed={candidate.languageCode === block?.languageCode}
              onClick={() => setLanguageCode(candidate.languageCode)}
            >
              {candidate.languageName}
            </button>
          ))}
        </div>
      ) : null}

      <div className={`slide-stage slide-stage--${shape} slide-stage--${content.urgency}`}>
        {headline || body ? (
          <div className="slide-stage-copy" ref={copyRef}>
            <p className="slide-stage-eyebrow">{content.urgency === "emergency" ? "Urgent campus notice" : "Campus notice"}</p>
            {headline ? <h3 {...language}>{headline}</h3> : null}
            {body ? <p className="slide-stage-body" {...language}>{body}</p> : null}
            {block ? <span className="slide-stage-language">{block.languageName}</span> : null}
          </div>
        ) : (
          <p className="slide-stage-empty">Your headline appears here, laid out the way the screen will carry it.</p>
        )}
      </div>

      <p className="slide-preview-note">
        {targetedPortrait && targetedLandscape
          ? "This announcement targets both landscape and portrait screens. Check the headline in each shape."
          : `Shown at the player's proportions, so wrapping matches the wall. Each slide holds for ${content.displayDurationSeconds} seconds.`}
      </p>
    </section>
  );
}
