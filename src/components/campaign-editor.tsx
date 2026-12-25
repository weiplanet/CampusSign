"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowLeft01Icon, ArrowRight01Icon, ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { CampaignCopyBlocks } from "@/components/campaign-copy-blocks";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RepeatFields } from "@/components/repeat-fields";
import { SaveTemplateDialog } from "@/components/save-template-dialog";
import { ScreenTargets } from "@/components/screen-targets";
import { CampaignSlidePreview } from "@/components/campaign-slide-preview";
import type { CampaignContent } from "@/lib/campaign-content";
import { urgencyLabel } from "@/lib/campaign-display";
import { hasEnded, neverShows, repeatProblem, toZonedDateTimeLocal, zonedDateTimeLocalToIso } from "@/lib/campaign-schedule";
import type { Screen } from "@/lib/demo-data";

type CampaignEditorProps = {
  tenantId: string;
  campaignId: string;
  initialContent: CampaignContent;
  initialScreenIds: string[];
  status: string;
  stateLabel: string;
  screens: Screen[];
  canEdit: boolean;
  canPublish: boolean;
};

export function CampaignEditor({ tenantId, campaignId, initialContent, initialScreenIds, status, stateLabel, screens, canEdit, canPublish }: CampaignEditorProps) {
  const router = useRouter();
  const [content, setContent] = useState(initialContent);
  const [selectedScreenIds, setSelectedScreenIds] = useState(initialScreenIds);
  const firstScreen = screens.find((screen) => screen.id === selectedScreenIds[0]);
  const phonesOnly = screens.every((screen) => screen.phoneSlug || !selectedScreenIds.includes(screen.id));
  // Only the saved targets can be reaching anyone; an unsaved tick is not live yet.
  const darkTargets = screens.filter((screen) => initialScreenIds.includes(screen.id) && screen.status !== "online").length;
  const reachNote = status === "published" && initialScreenIds.length
    ? darkTargets === 0
      ? null
      : darkTargets === initialScreenIds.length
        ? initialScreenIds.length === 1 ? "Published, but its screen is dark, so nobody is reading it" : `Published, but all ${initialScreenIds.length} screens are dark, so nobody is reading it`
        : `Reaching ${initialScreenIds.length - darkTargets} of ${initialScreenIds.length} screens; ${darkTargets === 1 ? "one is dark" : `${darkTargets} are dark`}`
    : null;
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<"draft" | "published" | "ended" | null>(null);
  const [isPending, startTransition] = useTransition();
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  // The schedule a publisher has been warned will not show. Changing it warns again.
  const schedule = JSON.stringify([content.startsAt, content.endsAt, content.repeat]);
  const [warnedSchedule, setWarnedSchedule] = useState<string | null>(null);
  const endedWarning = warnedSchedule === schedule;
  const invalidRepeat = Boolean(repeatProblem(content.repeat));

  function updateContent(update: Partial<CampaignContent>) {
    setContent((current) => ({ ...current, ...update }));
    setSuccess(null);
  }

  function updateSchedule(field: "startsAt" | "endsAt", value: string) {
    const timestamp = value ? zonedDateTimeLocalToIso(value, content.timezone) : null;
    if (value && !timestamp) {
      setScheduleError(`Choose a valid local time in ${content.timezone}.`);
      return;
    }
    setScheduleError(null);
    updateContent(field === "startsAt" ? { startsAt: timestamp } : { endsAt: timestamp });
  }

  function toggleScreen(screenId: string) {
    setSelectedScreenIds((current) => current.includes(screenId) ? current.filter((id) => id !== screenId) : [...current, screenId]);
    setSuccess(null);
  }

  function saveDraft() {
    setError(null);
    startTransition(async () => {
      try {
        const response = await fetch(`/api/campaigns/${campaignId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content, screenIds: selectedScreenIds }),
        });
        const body = (await response.json()) as { error?: string };
        if (!response.ok) throw new Error(body.error ?? "Campaign draft could not be saved.");
        setSuccess("draft");
        router.refresh();
      } catch (issue) {
        setError(issue instanceof Error ? issue.message : "Campaign draft could not be saved.");
      }
    });
  }

  function publishChanges() {
    setError(null);
    const ended = neverShows(content);
    if (ended && !endedWarning) {
      setSuccess(null);
      setWarnedSchedule(schedule);
      return;
    }
    startTransition(async () => {
      try {
        const response = await fetch(`/api/campaigns/${campaignId}/publish`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content, screenIds: selectedScreenIds }),
        });
        const body = (await response.json()) as { error?: string };
        if (!response.ok) throw new Error(body.error ?? "Campaign changes could not be published.");
        setSuccess(ended ? "ended" : "published");
        setWarnedSchedule(null);
        router.refresh();
      } catch (issue) {
        setError(issue instanceof Error ? issue.message : "Campaign changes could not be published.");
      }
    });
  }

  return (
    <div className="review-grid campaign-edit-grid">
      <section className="review-card" aria-labelledby="campaign-edit-title">
        <div className="review-heading"><div><h2 id="campaign-edit-title">{canEdit ? status === "published" ? "Edit published copy" : "Edit campaign draft" : "Campaign copy"}</h2><p>{canEdit ? status === "published" ? "Changes reach targeted displays only after you republish them." : "Save your changes as a draft, or publish when the campaign is ready." : "Your role allows you to view campaign details but not change them."}</p></div><span className={`urgency urgency--${content.urgency}`}>{content.urgency}</span></div>

        <fieldset className="campaign-edit-fields" disabled={!canEdit}>
        <label className="campaign-title-field">Campaign title<input maxLength={100} value={content.title} onChange={(event) => updateContent({ title: event.target.value })} /></label>

        <CampaignCopyBlocks copyBlocks={content.copyBlocks} disabled={!canEdit} onChange={(copyBlocks) => updateContent({ copyBlocks })} />

        <div className="review-controls">
          <div className="control-field"><label htmlFor="campaign-priority">Priority</label><Select value={content.urgency} onValueChange={(value) => updateContent({ urgency: value as CampaignContent["urgency"] })} disabled={!canEdit}><SelectTrigger id="campaign-priority" className="control-select"><SelectValue>{(value) => urgencyLabel(value as CampaignContent["urgency"])}</SelectValue></SelectTrigger><SelectContent alignItemWithTrigger={false}><SelectItem value="normal">Normal</SelectItem><SelectItem value="important">Important</SelectItem><SelectItem value="emergency">Emergency</SelectItem><SelectItem value="standby">Standby (if nothing else is on)</SelectItem></SelectContent></Select></div>
          <label>Display duration (seconds)<input type="number" min="5" max="60" value={content.displayDurationSeconds} onChange={(event) => updateContent({ displayDurationSeconds: Math.max(5, Math.min(60, Number(event.target.value) || 5)) })} /></label>
          <label>Starts<input type="datetime-local" value={toZonedDateTimeLocal(content.startsAt, content.timezone)} onChange={(event) => updateSchedule("startsAt", event.target.value)} /></label>
          <label>Ends<input type="datetime-local" value={toZonedDateTimeLocal(content.endsAt, content.timezone)} onChange={(event) => updateSchedule("endsAt", event.target.value)} /></label>
        </div>
        <RepeatFields repeat={content.repeat} timezone={content.timezone} disabled={!canEdit} onChange={(repeat) => updateContent({ repeat })} />
        </fieldset>
        {scheduleError ? <div className="generation-error" role="alert"><strong>Invalid campaign time</strong><span>{scheduleError}</span></div> : null}

        {!canEdit ? <div className="notice notice--demo"><strong>Read-only access</strong><span>Campaign changes are disabled for this account.</span></div> : !canPublish ? <div className="generation-error"><strong>Publishing restricted</strong><span>An owner or admin must publish these changes.</span></div> : null}
        {error ? <div className="generation-error" role="alert"><strong>Changes not saved</strong><span>{error}</span></div> : null}
        {endedWarning ? <div className="generation-error" role="alert"><strong>{hasEnded(content.endsAt) ? "This notice has already ended" : "This notice would never show"}</strong><span>{!hasEnded(content.endsAt) ? "Its repeat days and times do not come up again before it ends. Change them or the dates, or publish it anyway." : status === "published" ? "Republishing takes it off its screens. To keep it playing, choose a later end time." : "No screen will show it. Choose a later end time, or publish it anyway."}</span></div> : null}
        {success === "ended" && status === "published" ? <div className="publish-success" role="status"><strong>Changes published</strong><span>{hasEnded(content.endsAt) ? "The end time has passed" : "Its repeat does not come up before it ends"}, so no screen will show this notice.</span></div> : null}
        {success === "draft" ? <div className="publish-success" role="status"><strong>Draft saved</strong><span>Your changes remain unpublished.</span></div> : null}
        {success === "published" && status === "published" ? <div className="publish-success" role="status"><strong>Changes published</strong><span>{phonesOnly ? "Students see it the next time they open the phone page." : "Targeted players will refresh within five seconds."}</span>{firstScreen ? <Link href={firstScreen.phoneSlug ? `/s/${firstScreen.phoneSlug}` : `/player/${firstScreen.id}`} target="_blank">{firstScreen.phoneSlug ? "Open phone page" : "Open player"} <AppIcon icon={ArrowUpRight01Icon} size={14} /></Link> : null}</div> : null}

        <div className="review-actions"><Link className="button button--secondary" href="/studio/campaigns"><AppIcon icon={ArrowLeft01Icon} size={15} />Campaigns</Link><div><span>{stateLabel} campaign</span>{canEdit ? <SaveTemplateDialog tenantId={tenantId} content={content} /> : null}{status !== "published" && canEdit ? <button className="button button--secondary async-action" type="button" disabled={isPending || invalidRepeat} onClick={saveDraft}>{isPending ? <><i className="spinner" /> Saving…</> : "Save draft"}</button> : null}<button className="button button--primary async-action" type="button" disabled={!canPublish || !selectedScreenIds.length || isPending || invalidRepeat} onClick={publishChanges}>{isPending ? <><i className="spinner" /> Working…</> : endedWarning ? <>Publish anyway <AppIcon icon={ArrowRight01Icon} size={15} /></> : status === "published" ? <>Save & republish <AppIcon icon={ArrowRight01Icon} size={15} /></> : <>Approve & publish <AppIcon icon={ArrowRight01Icon} size={15} /></>}</button></div></div>
      </section>

      <div className="composer-side">
      <CampaignSlidePreview content={content} targetScreens={screens.filter((screen) => selectedScreenIds.includes(screen.id))} />
      <aside className="proposal-summary" aria-label="Campaign schedule and targeting">
        <h2>Where this runs</h2>
        {reachNote ? <p className="campaign-reach campaign-reach--block">{reachNote}</p> : null}
        <dl><div><dt>Status</dt><dd>{stateLabel}</dd></div><div><dt>Languages</dt><dd>{content.copyBlocks.length}</dd></div><div><dt>Timezone</dt><dd>{content.timezone}</dd></div></dl>
        <ScreenTargets screens={screens} selectedIds={selectedScreenIds} disabled={!canEdit} onToggle={toggleScreen} onChange={(screenIds) => { setSelectedScreenIds(screenIds); setSuccess(null); }} />
      </aside>
      </div>
    </div>
  );
}
