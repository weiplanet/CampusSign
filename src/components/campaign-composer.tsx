"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { CampaignCopyBlocks } from "@/components/campaign-copy-blocks";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RepeatFields } from "@/components/repeat-fields";
import { SaveTemplateDialog } from "@/components/save-template-dialog";
import { ScreenTargets } from "@/components/screen-targets";
import { CampaignSlidePreview } from "@/components/campaign-slide-preview";
import { TemplatePicker } from "@/components/template-picker";
import { createDraftCampaignContent, type CampaignContent, type SupportedLanguageCode } from "@/lib/campaign-content";
import { urgencyLabel } from "@/lib/campaign-display";
import { repeatProblem, toZonedDateTimeLocal, zonedDateTimeLocalToIso } from "@/lib/campaign-schedule";
import type { Screen } from "@/lib/demo-data";
import { applyNoticeTemplate, type NoticeTemplate } from "@/lib/notice-templates";

type CampaignComposerProps = {
  tenantId: string;
  screens: Screen[];
  timezone: string;
  defaultLanguageCode: SupportedLanguageCode;
  templates: NoticeTemplate[];
  templatesError: string | null;
  canDeleteTemplates: boolean;
};

export function CampaignComposer({ tenantId, screens, timezone, defaultLanguageCode, templates, templatesError, canDeleteTemplates }: CampaignComposerProps) {
  const router = useRouter();
  const [content, setContent] = useState<CampaignContent>(() => createDraftCampaignContent({ timezone, languageCode: defaultLanguageCode }));
  const [selectedScreenIds, setSelectedScreenIds] = useState<string[]>([]);
  // Undo is offered until the filled-in wording is edited.
  const [applied, setApplied] = useState<{ name: string; before: CampaignContent; after: CampaignContent } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const campusCount = new Set(screens.map((screen) => screen.campus)).size;
  const isComplete = content.title.trim().length > 0 && content.copyBlocks.every((block) => block.headline.trim().length > 0 && block.body.trim().length > 0) && !repeatProblem(content.repeat);

  function fillFromTemplate(template: NoticeTemplate) {
    const after = applyNoticeTemplate(content, template);
    setApplied({ name: template.name, before: content, after });
    setContent(after);
  }

  function updateSchedule(field: "startsAt" | "endsAt", value: string) {
    const timestamp = value ? zonedDateTimeLocalToIso(value, content.timezone) : null;
    if (value && !timestamp) {
      setScheduleError(`Choose a valid local time in ${content.timezone}.`);
      return;
    }
    setScheduleError(null);
    setContent((current) => field === "startsAt" ? { ...current, startsAt: timestamp } : { ...current, endsAt: timestamp });
  }

  function toggleScreen(screenId: string) {
    setSelectedScreenIds((current) => current.includes(screenId) ? current.filter((id) => id !== screenId) : [...current, screenId]);
  }

  function saveDraft() {
    setError(null);
    startTransition(async () => {
      try {
        const response = await fetch("/api/campaigns", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content, screenIds: selectedScreenIds, tenantId }),
        });
        const body = (await response.json()) as { campaignId?: string; error?: string };
        if (!response.ok || !body.campaignId) throw new Error(body.error ?? "The campaign draft could not be saved.");
        router.push(`/studio/campaigns/${body.campaignId}`);
      } catch (issue) {
        setError(issue instanceof Error ? issue.message : "The campaign draft could not be saved.");
      }
    });
  }

  return (
    <div className="composer-grid">
      <section className="composer-card" aria-labelledby="composer-title">
        <div className="step-label"><span>1</span><div><strong id="composer-title">Write the announcement</strong><small>Add a headline and screen copy for every language your campus reads.</small></div></div>

        {templates.length ? <TemplatePicker templates={templates} tenantId={tenantId} canDelete={canDeleteTemplates} onUse={fillFromTemplate} /> : null}
        {templatesError ? <div className="generation-error" role="alert"><strong>Templates unavailable</strong><span>{templatesError}</span></div> : null}
        {applied && applied.after === content ? <p className="template-applied" role="status">Filled in from “{applied.name}”. Check the details, then choose dates and screens. <button type="button" onClick={() => setContent(applied.before)}>Undo</button></p> : null}

        <label className="campaign-title-field">Campaign title<input maxLength={100} value={content.title} onChange={(event) => setContent((current) => ({ ...current, title: event.target.value }))} /></label>

        <CampaignCopyBlocks copyBlocks={content.copyBlocks} onChange={(copyBlocks) => setContent((current) => ({ ...current, copyBlocks }))} />

        <div className="review-controls">
          <div className="control-field"><label htmlFor="campaign-priority">Priority</label><Select value={content.urgency} onValueChange={(value) => setContent((current) => ({ ...current, urgency: value as CampaignContent["urgency"] }))}><SelectTrigger id="campaign-priority" className="control-select"><SelectValue>{(value) => urgencyLabel(value as CampaignContent["urgency"])}</SelectValue></SelectTrigger><SelectContent alignItemWithTrigger={false}><SelectItem value="normal">Normal</SelectItem><SelectItem value="important">Important</SelectItem><SelectItem value="emergency">Emergency</SelectItem><SelectItem value="standby">Standby (if nothing else is on)</SelectItem></SelectContent></Select></div>
          <label>Display duration (seconds)<input type="number" min="5" max="60" value={content.displayDurationSeconds} onChange={(event) => setContent((current) => ({ ...current, displayDurationSeconds: Math.max(5, Math.min(60, Number(event.target.value) || 5)) }))} /></label>
          <label>Starts<input type="datetime-local" value={toZonedDateTimeLocal(content.startsAt, content.timezone)} onChange={(event) => updateSchedule("startsAt", event.target.value)} /></label>
          <label>Ends<input type="datetime-local" value={toZonedDateTimeLocal(content.endsAt, content.timezone)} onChange={(event) => updateSchedule("endsAt", event.target.value)} /></label>
        </div>
        <RepeatFields repeat={content.repeat} timezone={content.timezone} onChange={(repeat) => setContent((current) => ({ ...current, repeat }))} />
        {scheduleError ? <div className="generation-error" role="alert"><strong>Invalid campaign time</strong><span>{scheduleError}</span></div> : null}
        {error ? <div className="generation-error" role="alert"><strong>Draft not saved</strong><span>{error}</span></div> : null}

        <div className="composer-actions"><p>Campaign times use {content.timezone}. An owner or admin publishes the draft.</p><SaveTemplateDialog tenantId={tenantId} content={content} /><button className="button button--primary async-action" type="button" onClick={saveDraft} disabled={isPending || !isComplete}>{isPending ? <><i className="spinner" /> Saving draft…</> : <>Save draft <AppIcon icon={ArrowRight01Icon} size={15} /></>}</button></div>
      </section>

      <div className="composer-side">
      <CampaignSlidePreview content={content} targetScreens={screens.filter((screen) => selectedScreenIds.includes(screen.id))} />
      <aside className="target-card" aria-labelledby="target-title">
        <h2 id="target-title">{screens.length} screen{screens.length === 1 ? "" : "s"} across {campusCount} campus{campusCount === 1 ? "" : "es"}</h2><p>Choose the displays this announcement should reach.</p>
        <ScreenTargets screens={screens} selectedIds={selectedScreenIds} onToggle={toggleScreen} onChange={setSelectedScreenIds} />
      </aside>
      </div>
    </div>
  );
}
