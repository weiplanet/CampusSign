"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { ArrowUpRight01Icon, FileImageIcon, FilePlayIcon, FolderLibraryIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { CampaignActions } from "@/components/campaign-actions";
import { MediaPreviewDialog } from "@/components/media-preview-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Urgency } from "@/lib/campaign-content";
import { campaignDisplayState, rotationKindLabel, urgencyLabel } from "@/lib/campaign-display";
import { hasEnded, neverShows, repeatProblem, toZonedDateTimeLocal, zonedDateTimeLocalToIso, type WeeklyRepeat } from "@/lib/campaign-schedule";
import { RepeatFields } from "@/components/repeat-fields";
import { ScreenGroupButtons } from "@/components/screen-group-buttons";
import { screenStatusLabel } from "@/lib/screen-status";
import type { Screen } from "@/lib/demo-data";
import type { EditableMediaCampaign, MediaAsset } from "@/lib/media-data";
import { cleanupLimit, deleteUnusedMedia, removeMediaObjects } from "@/lib/media-cleanup";
import { findMedia, type MediaKindFilter } from "@/lib/media-search";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type MediaLibraryProps = {
  assets: MediaAsset[];
  screens: Screen[];
  tenantId: string;
  defaultTimezone: string;
  configured: boolean;
  canUpload: boolean;
  canSchedule: boolean;
  canDelete: boolean;
  initialCampaign: EditableMediaCampaign | null;
};

const supportedTypes = new Set(["image/jpeg", "image/png", "video/mp4", "application/pdf"]);
const imageLimit = 25 * 1024 * 1024;
const videoLimit = 250 * 1024 * 1024;
const pdfLimit = 50 * 1024 * 1024;
function wallTimeFromNow(hours: number, timezone: string) {
  const date = new Date(Date.now() + hours * 60 * 60 * 1000);
  date.setSeconds(0, 0);
  return toZonedDateTimeLocal(date.toISOString(), timezone);
}

function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.ceil(bytes / 1024)} KB`;
}

function storageFilename(name: string) {
  const safeName = name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return safeName || "media";
}

const kindLabels: Record<MediaKindFilter, string> = { all: "All types", image: "Images", document: "PDFs", video: "Videos" };

function fileDetails(asset: MediaAsset) {
  return `${asset.mimeType} · ${formatBytes(asset.sizeBytes)}${asset.kind === "document" ? ` · ${asset.pageCount} pages` : ""}`;
}

function usage(campaigns: MediaAsset["campaigns"]) {
  if (!campaigns.length) return "Unused";
  return `Used in “${campaigns[0].title}”${campaigns.length > 1 ? ` and ${campaigns.length - 1} more` : ""}`;
}

function storageTotal(assets: MediaAsset[]) {
  return formatBytes(assets.reduce((sum, asset) => sum + asset.storageBytes, 0));
}

// The schedule dialog scrolls, so a new message can land below the visible part.
function scrollToMessage(message: HTMLDivElement | null) {
  message?.scrollIntoView({ block: "center" });
}

export function MediaLibrary({ assets, screens, tenantId, defaultTimezone, configured, canUpload, canSchedule, canDelete, initialCampaign }: MediaLibraryProps) {
  const router = useRouter();
  const initialTimezone = initialCampaign?.timezone ?? defaultTimezone;
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [assetTitle, setAssetTitle] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [isUploading, startUpload] = useTransition();
  const [selectedAsset, setSelectedAsset] = useState<MediaAsset | null>(() => initialCampaign ? assets.find((asset) => asset.id === initialCampaign.assetId) ?? null : null);
  const [editingCampaignId, setEditingCampaignId] = useState(initialCampaign?.id ?? null);
  const [campaignTitle, setCampaignTitle] = useState(initialCampaign?.title ?? "");
  const [urgency, setUrgency] = useState<Urgency>(initialCampaign?.urgency ?? "normal");
  const [timezone, setTimezone] = useState(initialTimezone);
  const [startsAt, setStartsAt] = useState(() => initialCampaign ? toZonedDateTimeLocal(initialCampaign.startsAt, initialTimezone) : wallTimeFromNow(0, defaultTimezone));
  const [endsAt, setEndsAt] = useState(() => initialCampaign ? toZonedDateTimeLocal(initialCampaign.endsAt, initialTimezone) : wallTimeFromNow(24, defaultTimezone));
  const [repeat, setRepeat] = useState<WeeklyRepeat | null>(initialCampaign?.repeat ?? null);
  const [duration, setDuration] = useState(initialCampaign?.displayDurationSeconds ?? 12);
  const [selectedScreenIds, setSelectedScreenIds] = useState<string[]>(initialCampaign?.screenIds ?? []);
  const firstScreen = screens.find((screen) => screen.id === selectedScreenIds[0]);
  const onPhones = screens.some((screen) => screen.phoneSlug && selectedScreenIds.includes(screen.id));
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [scheduledCampaignId, setScheduledCampaignId] = useState<string | null>(null);
  const [isScheduling, startScheduling] = useTransition();
  // The schedule a publisher has been warned will not show. Changing it warns again.
  const scheduleKey = JSON.stringify([startsAt, endsAt, timezone, repeat]);
  const [warnedSchedule, setWarnedSchedule] = useState<string | null>(null);
  const endedWarning = warnedSchedule === scheduleKey;
  const pastEnd = hasEnded(zonedDateTimeLocalToIso(endsAt, timezone));
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<MediaKindFilter>("all");
  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [cleanupError, setCleanupError] = useState("");
  const [deletedCount, setDeletedCount] = useState(0);
  const [pendingPaths, setPendingPaths] = useState<string[]>([]);
  const [isDeleting, startDeleting] = useTransition();
  // A campaign that was taken down is a draft: saving it puts it on screens again.
  const editingPublished = editingCampaignId !== null && initialCampaign?.status === "published";
  const unused = assets.filter((asset) => asset.campaignCount === 0);
  const visibleAssets = findMedia(unusedOnly ? unused : assets, query, kind);
  // Only files on show can be deleted, so a search never hides part of a selection.
  const checked = visibleAssets.filter((asset) => asset.campaignCount === 0 && checkedIds.includes(asset.id));
  const isSearching = query.trim() !== "" || kind !== "all";

  function cleanup() {
    const client = createSupabaseBrowserClient();
    if (!client || !canDelete || isDeleting) return;
    startDeleting(async () => {
      if (pendingPaths.length) {
        setPendingPaths(await removeMediaObjects(client, tenantId, pendingPaths));
        return;
      }
      setCleanupError("");
      setDeletedCount(0);
      setUploadSuccess(null);
      try {
        const { count, paths } = await deleteUnusedMedia(client, tenantId, checked);
        setDeletedCount(count);
        setPendingPaths(await removeMediaObjects(client, tenantId, paths));
      } catch (error) {
        setCleanupError(error instanceof Error ? error.message : "Could not confirm deletion. Refresh the library.");
      } finally {
        setCheckedIds([]);
        setConfirming(false);
        router.refresh();
      }
    });
  }

  function chooseFile(nextFile: File | null) {
    setUploadError(null);
    setUploadSuccess(null);
    setFile(nextFile);
    if (nextFile) setAssetTitle(nextFile.name.replace(/\.[^.]+$/, ""));
  }

  function upload() {
    if (!file) return;
    if (!supportedTypes.has(file.type)) {
      setUploadError("Choose a JPEG, PNG, MP4, or PDF file.");
      return;
    }
    const kind = file.type === "video/mp4" ? "video" : file.type === "application/pdf" ? "document" : "image";
    const sizeLimit = kind === "video" ? videoLimit : kind === "document" ? pdfLimit : imageLimit;
    if (file.size > sizeLimit) {
      setUploadError(`${kind === "video" ? "Videos" : kind === "document" ? "PDFs" : "Images"} must be ${kind === "video" ? "250" : kind === "document" ? "50" : "25"} MB or smaller.`);
      return;
    }
    if (!assetTitle.trim()) {
      setUploadError("Give this asset a title.");
      return;
    }

    startUpload(async () => {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setUploadError("Uploads are turned off in this demo workspace.");
        return;
      }
      setUploadProgress(kind === "document" ? "Preparing PDF pages…" : "Uploading file…");
      const assetId = crypto.randomUUID();
      const storagePath = kind === "document" ? `${tenantId}/${assetId}/source.pdf` : `${tenantId}/${assetId}-${storageFilename(file.name)}`;
      let renderedPages: Awaited<ReturnType<typeof import("@/lib/pdf-render")["renderPdfPages"]>> = [];
      try {
        renderedPages = kind === "document"
          ? await import("@/lib/pdf-render").then(({ renderPdfPages }) => renderPdfPages(file, (page, total) => setUploadProgress(`Rendering page ${page} of ${total}…`)))
          : [];
      } catch (issue) {
        setUploadProgress(null);
        setUploadError(issue instanceof Error ? issue.message : "The PDF could not be converted.");
        return;
      }
      const uploadedPaths: string[] = [];
      const { error: storageError } = await supabase.storage.from("campaign-media").upload(storagePath, file, { contentType: file.type, upsert: false });
      if (storageError) {
        setUploadProgress(null);
        setUploadError(storageError.message);
        return;
      }
      uploadedPaths.push(storagePath);

      if (kind === "document") {
        for (const page of renderedPages) {
          setUploadProgress(`Uploading page ${page.pageNumber} of ${renderedPages.length}…`);
          const pagePath = `${tenantId}/${assetId}/pages/${String(page.pageNumber).padStart(4, "0")}.png`;
          const { error: pageUploadError } = await supabase.storage.from("campaign-media").upload(pagePath, page.blob, { contentType: "image/png", upsert: false });
          if (pageUploadError) {
            await supabase.storage.from("campaign-media").remove(uploadedPaths);
            setUploadProgress(null);
            setUploadError(pageUploadError.message);
            return;
          }
          uploadedPaths.push(pagePath);
        }
      }

      const { error: recordError } = kind === "document"
        ? await supabase.rpc("create_document_asset", {
            target_asset_id: assetId,
            target_tenant_id: tenantId,
            asset_title: assetTitle.trim(),
            document_path: storagePath,
            document_size: file.size,
            document_pages: renderedPages.map((page) => ({ pageNumber: page.pageNumber, storagePath: uploadedPaths[page.pageNumber], sizeBytes: page.blob.size, width: page.width, height: page.height })),
          })
        : await supabase.from("media_assets").insert({ tenant_id: tenantId, title: assetTitle.trim(), kind, mime_type: file.type, storage_path: storagePath, size_bytes: file.size });
      if (recordError) {
        await supabase.storage.from("campaign-media").remove(uploadedPaths);
        setUploadProgress(null);
        setUploadError(recordError.message);
        return;
      }

      setFile(null);
      setAssetTitle("");
      if (fileInput.current) fileInput.current.value = "";
      setUploadSuccess("Asset added to the library.");
      setUploadProgress(null);
      router.refresh();
    });
  }

  function openScheduler(asset: MediaAsset) {
    setSelectedAsset(asset);
    setEditingCampaignId(null);
    setCampaignTitle(asset.title);
    setUrgency("normal");
    setTimezone(defaultTimezone);
    setStartsAt(wallTimeFromNow(0, defaultTimezone));
    setEndsAt(wallTimeFromNow(24, defaultTimezone));
    setRepeat(null);
    setDuration(asset.kind === "video" ? 60 : 12);
    setSelectedScreenIds([]);
    setScheduleError(null);
    setScheduledCampaignId(null);
    setWarnedSchedule(null);
  }

  function closeScheduler() {
    setSelectedAsset(null);
    if (editingCampaignId) router.replace("/studio/campaigns?view=library");
  }

  function toggleScreen(screenId: string) {
    setSelectedScreenIds((current) => current.includes(screenId) ? current.filter((id) => id !== screenId) : [...current, screenId]);
  }

  function schedule() {
    if (!selectedAsset) return;
    const startTimestamp = zonedDateTimeLocalToIso(startsAt, timezone);
    const endTimestamp = zonedDateTimeLocalToIso(endsAt, timezone);
    if (!startTimestamp || !endTimestamp || Date.parse(endTimestamp) <= Date.parse(startTimestamp)) {
      setScheduleError(`Choose a valid start and end time in ${timezone}.`);
      return;
    }
    if (!selectedScreenIds.length) {
      setScheduleError("Select at least one screen.");
      return;
    }
    if (neverShows({ startsAt: startTimestamp, endsAt: endTimestamp, timezone, repeat }) && !endedWarning) {
      setScheduleError(null);
      setWarnedSchedule(scheduleKey);
      return;
    }

    startScheduling(async () => {
      setScheduleError(null);
      const response = await fetch("/api/media-campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: editingCampaignId ?? undefined,
          tenantId,
          assetId: selectedAsset.id,
          title: campaignTitle,
          urgency,
          timezone,
          startsAt: startTimestamp,
          endsAt: endTimestamp,
          repeat,
          displayDurationSeconds: duration,
          screenIds: selectedScreenIds,
        }),
      });
      const body = (await response.json()) as { campaignId?: string; error?: string };
      if (!response.ok || !body.campaignId) {
        setScheduleError(body.error ?? "The media campaign could not be scheduled.");
        return;
      }
      setScheduledCampaignId(body.campaignId);
      router.refresh();
    });
  }

  // A control that refuses to work says why, above the controls and on focus,
  // rather than leaving a dead file picker that looks fully operational.
  const uploadLock = !canUpload && configured ? "media-upload-restriction" : undefined;

  return (
    <div className="media-workspace">
      {configured ? <section className="media-upload-panel" aria-labelledby="media-upload-title">
        <div><h2 id="media-upload-title">One file, ready for every campus.</h2><p>JPEG/PNG up to 25 MB, static PDF up to 50 MB, or browser-compatible MP4 up to 250 MB.</p></div>
        {uploadLock ? <div className="notice notice--restricted" id={uploadLock}><strong>Adding files needs editor access</strong><span>Ask an owner or admin to raise this account&rsquo;s role. You can still browse the library.</span></div> : null}
        <div className="media-upload-fields">
          <label className="media-file-field"><span>Choose media</span><input ref={fileInput} type="file" accept="image/jpeg,image/png,video/mp4,application/pdf" disabled={!canUpload || isUploading} aria-describedby={uploadLock} onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} /></label>
          <label><span>Library title</span><input value={assetTitle} maxLength={120} disabled={!canUpload || isUploading} aria-describedby={uploadLock} onChange={(event) => setAssetTitle(event.target.value)} placeholder="Open house welcome screen" /></label>
          <button className="button button--primary async-action" type="button" disabled={!file || !canUpload || isUploading} aria-describedby={uploadLock} onClick={upload}>{isUploading ? <><i className="spinner" /> Uploading…</> : "Add to library"}</button>
        </div>
        {file ? <p className="media-file-note"><strong>{file.name}</strong> · {formatBytes(file.size)}</p> : null}
        {uploadProgress ? <p className="media-file-note" role="status">{uploadProgress}</p> : null}
        {uploadError ? <div className="generation-error" role="alert"><strong>Upload failed</strong><span>{uploadError}</span></div> : null}
        {uploadSuccess ? <div className="publish-success" role="status"><strong>{uploadSuccess}</strong><span>It is ready to schedule.</span></div> : null}
      </section> : <p className="panel-note">Schedule a sample file to see it on a demo screen. Uploads and deletion require a connected workspace.</p>}

      <section className="media-library-panel" aria-labelledby="media-library-title">
        <div className="panel-heading flex-wrap">
          <div><h2 id="media-library-title">Library shelf</h2></div>
          <div className="media-filters" role="search">
          <Input type="search" aria-label="Search files by title or campaign" placeholder="Search title or campaign" value={query} disabled={isDeleting} onChange={(event) => {
            setQuery(event.target.value);
            setCheckedIds([]);
          }} />
          <Select value={kind} disabled={isDeleting} onValueChange={(value) => {
            setKind(value as MediaKindFilter);
            setCheckedIds([]);
          }}><SelectTrigger aria-label="File type"><SelectValue>{(value) => kindLabels[value as MediaKindFilter]}</SelectValue></SelectTrigger><SelectContent alignItemWithTrigger={false}>{Object.entries(kindLabels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={unusedOnly} disabled={isDeleting} onCheckedChange={(value) => {
              setUnusedOnly(value);
              setCheckedIds([]);
            }} />
            Unused only ({unused.length} of {assets.length})
          </label>
          </div>
        </div>
        {unusedOnly && visibleAssets.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 text-sm">
          <span>{storageTotal(visibleAssets)} unused · Includes PDF pages</span>
          {canDelete && !pendingPaths.length && <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" disabled={isDeleting} onClick={() => setCheckedIds(checked.length ? [] : visibleAssets.slice(0, cleanupLimit).map((asset) => asset.id))}>
              {checked.length ? "Clear selection" : visibleAssets.length > cleanupLimit ? `Select first ${cleanupLimit}` : "Select all"}
            </Button>
            <Button variant="destructive" disabled={!checked.length || isDeleting} onClick={() => setConfirming(true)}>
              Delete selected{checked.length ? ` (${checked.length} · ${storageTotal(checked)})` : ""}
            </Button>
          </div>}
        </div>}
        {cleanupError && <div className="generation-error" role="alert">{cleanupError}</div>}
        {pendingPaths.length > 0 ? <div className="generation-error" role="alert">
          <span>Removed from the library, but storage cleanup is incomplete.</span>
          <Button variant="outline" disabled={isDeleting} onClick={cleanup}>{isDeleting ? "Retrying…" : "Retry storage cleanup"}</Button>
        </div> : deletedCount > 0 && <div className="publish-success" role="status">Deleted {deletedCount} unused file{deletedCount === 1 ? "" : "s"}.</div>}
        {isSearching ? <p className="media-result-count" role="status">{visibleAssets.length} file{visibleAssets.length === 1 ? "" : "s"} found</p> : null}
        {visibleAssets.length ? <div className="media-grid">{visibleAssets.map((asset) => (
          <article className="media-card" key={asset.id}>
            <div className="media-preview">
              {asset.previewUrl && (asset.kind === "image" || asset.kind === "document") ? <Image src={asset.previewUrl} alt="" fill sizes="(max-width: 760px) 100vw, 33vw" unoptimized /> : null}
              {asset.previewUrl && asset.kind === "video" ? <video src={asset.previewUrl} controls preload="metadata" /> : null}
              {!asset.previewUrl ? <span>{asset.kind === "video" ? <AppIcon icon={FilePlayIcon} size={30} /> : asset.kind === "document" ? "PDF" : <AppIcon icon={FileImageIcon} size={30} />}</span> : null}
              <small>{rotationKindLabel(asset.kind)}</small>
            </div>
            <div className="media-card-copy">
              <h3>{asset.title}</h3>
              <p>{fileDetails(asset)}</p>
              {unusedOnly && canDelete && !pendingPaths.length ? <label className="flex items-center gap-2 text-sm">
                <Checkbox aria-label={`Select ${asset.title}`} checked={checkedIds.includes(asset.id)}
                  disabled={isDeleting || (checked.length >= cleanupLimit && !checkedIds.includes(asset.id))}
                  onCheckedChange={(value) => setCheckedIds((ids) => value ? [...ids, asset.id] : ids.filter((id) => id !== asset.id))} />
                Select · {formatBytes(asset.storageBytes)}
              </label> : <p className="media-usage">{usage(asset.campaigns)}</p>}
              <Button variant="outline" size="lg" type="button" aria-label={`Preview ${asset.title}`} onClick={() => setPreviewAsset(asset)}>Preview</Button>
              <Button variant="outline" size="lg" type="button" disabled={!canSchedule || isDeleting} onClick={() => openScheduler(asset)}>Schedule campaign</Button>
            </div>
          </article>
        ))}</div> : isSearching ? <div className="media-empty"><h3>No files found</h3><p>Try fewer words, another type{unusedOnly ? ", or turn off “Unused only”" : ""}.</p><Button variant="outline" onClick={() => { setQuery(""); setKind("all"); }}>Clear search</Button></div> : unusedOnly ? <div className="media-empty"><h3>No unused files</h3><p>Turn off “Unused only” to see the full library.</p></div> : <div className="media-empty"><span><AppIcon icon={FolderLibraryIcon} size={32} /></span><h3>Your library is ready.</h3><p>Upload the first approved image or video to schedule it across campus screens.</p></div>}
      </section>

      <Dialog open={confirming && canDelete && checked.length > 0} onOpenChange={(open) => { if (!isDeleting) setConfirming(open); }}>
        <DialogContent showCloseButton={!isDeleting}>
          <DialogHeader>
            <DialogTitle>Delete {checked.length} unused file{checked.length === 1 ? "" : "s"}?</DialogTitle>
            <DialogDescription>This permanently removes {storageTotal(checked)} from storage, including any rendered PDF pages. This cannot be undone.</DialogDescription>
          </DialogHeader>
          <ul className="max-h-48 overflow-y-auto text-sm">{checked.map((asset) => <li className="wrap-anywhere" key={asset.id}>{asset.title}</li>)}</ul>
          <DialogFooter>
            <Button variant="outline" disabled={isDeleting} onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="destructive" disabled={isDeleting} onClick={cleanup}>{isDeleting ? "Deleting…" : "Delete permanently"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {previewAsset ? <MediaPreviewDialog asset={previewAsset} details={fileDetails(previewAsset)} onClose={() => setPreviewAsset(null)} /> : null}

      {selectedAsset ? <Dialog open onOpenChange={(open) => { if (!open && !isScheduling) closeScheduler(); }}>
        <DialogContent className="media-schedule-dialog" showCloseButton={!isScheduling}>
          <DialogHeader className="media-schedule-heading">
            <div><DialogTitle id="media-schedule-title">{editingCampaignId ? "Change where and when it plays" : "Where and when should it play?"}</DialogTitle><DialogDescription>{selectedAsset.title}</DialogDescription></div>
          </DialogHeader>
          <div className="media-schedule-grid">
            <div className="media-schedule-fields">
              <Field><FieldLabel htmlFor="campaign-title">Campaign title</FieldLabel><Input id="campaign-title" value={campaignTitle} maxLength={100} onChange={(event) => setCampaignTitle(event.target.value)} />{onPhones ? <FieldDescription>Students see this title above the {selectedAsset.kind === "document" ? "PDF" : selectedAsset.kind}.</FieldDescription> : null}</Field>
              <div className="field-row">
                <Field><FieldLabel htmlFor="campaign-priority">Priority</FieldLabel><Select value={urgency} onValueChange={(value) => setUrgency(value as typeof urgency)}><SelectTrigger id="campaign-priority" className="media-select-trigger"><SelectValue>{(value) => urgencyLabel(value as typeof urgency)}</SelectValue></SelectTrigger><SelectContent alignItemWithTrigger={false}><SelectItem value="normal">Normal</SelectItem><SelectItem value="important">Important</SelectItem><SelectItem value="emergency">Emergency</SelectItem><SelectItem value="standby">Standby (if nothing else is on)</SelectItem></SelectContent></Select></Field>
                <Field><FieldLabel htmlFor="campaign-duration">{selectedAsset.kind === "document" ? "Seconds per PDF page" : "Display duration (seconds)"}</FieldLabel><Input id="campaign-duration" type="number" min="5" max="3600" value={duration} onChange={(event) => setDuration(Math.max(5, Math.min(3600, Number(event.target.value) || 5)))} /></Field>
              </div>
              <div className="field-row">
                <Field><FieldLabel htmlFor="campaign-start">Starts</FieldLabel><Input id="campaign-start" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} /></Field>
                <Field><FieldLabel htmlFor="campaign-end">Ends</FieldLabel><Input id="campaign-end" type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} /></Field>
              </div>
              <Field><FieldLabel htmlFor="campaign-timezone">Timezone</FieldLabel>
                <select id="campaign-timezone" value={timezone} onChange={(event) => setTimezone(event.target.value)}>
                  {[...new Set([defaultTimezone, initialTimezone, "UTC", ...Intl.supportedValuesOf("timeZone")])].map((zone) => <option key={zone}>{zone}</option>)}
                </select>
              </Field>
              <RepeatFields repeat={repeat} timezone={timezone} onChange={setRepeat} />
            </div>
            <FieldSet className="media-screen-picker">
              <FieldLegend>{selectedScreenIds.length} target screen{selectedScreenIds.length === 1 ? "" : "s"}</FieldLegend>
              <FieldDescription>Choose where this approved media should enter the rotation.</FieldDescription>
              <ScreenGroupButtons screens={screens} selectedIds={selectedScreenIds} onChange={setSelectedScreenIds} />
              <FieldGroup data-slot="checkbox-group">{screens.map((screen) => <Field className="target-option" orientation="horizontal" key={screen.id}><Checkbox id={`target-${screen.id}`} checked={selectedScreenIds.includes(screen.id)} onCheckedChange={() => toggleScreen(screen.id)} /><FieldLabel className="screen-choice-label" htmlFor={`target-${screen.id}`}><span><b>{screen.name}</b><small>{screen.campus} · {screen.location}</small>{screen.phoneSlug ? <small className="public-note">Public page. Leave out names and personal details.</small> : <small className="target-status"><span className={`status-dot status-dot--${screen.status}`} aria-hidden="true" />{screenStatusLabel(screen.status)}</small>}</span></FieldLabel></Field>)}</FieldGroup>
            </FieldSet>
          </div>
          {scheduleError ? <div ref={scrollToMessage} className="generation-error" role="alert"><strong>Campaign not {editingPublished ? "updated" : "scheduled"}</strong><span>{scheduleError}</span></div> : null}
          {endedWarning && !scheduledCampaignId ? <div ref={scrollToMessage} className="generation-error" role="alert"><strong>{pastEnd ? "This end time has already passed" : "This campaign would never show"}</strong><span>{!pastEnd ? "Its repeat days and times do not come up again before it ends. Change them or the dates, or save it anyway." : editingPublished ? "Saving takes this campaign off its screens. To keep it playing, choose a later end time." : "No screen will show it. Choose a later end time, or schedule it anyway."}</span></div> : null}
          {scheduledCampaignId ? <div ref={scrollToMessage} className="publish-success" role="status"><strong>Campaign {editingPublished ? "updated" : "scheduled"}</strong><span>{endedWarning ? `${pastEnd ? "The end time has passed" : "Its repeat does not come up before it ends"}, so no screen will show it.` : "The selected screens will use it during this time window."}</span>{firstScreen && !endedWarning ? <Link href={firstScreen.phoneSlug ? `/s/${firstScreen.phoneSlug}` : `/player/${firstScreen.id}`} target="_blank">{firstScreen.phoneSlug ? "Open phone page" : "Open player"} <AppIcon icon={ArrowUpRight01Icon} size={14} /></Link> : null}</div> : null}
          <DialogFooter className="media-schedule-actions">{editingCampaignId && initialCampaign ? <CampaignActions campaignId={editingCampaignId} title={initialCampaign.title} onScreens={["live", "scheduled"].includes(campaignDisplayState(initialCampaign, new Date()).key)} isMedia canManage={canSchedule} /> : null}<Button variant="outline" size="lg" type="button" disabled={isScheduling} onClick={closeScheduler}>Cancel</Button><Button className="async-action" size="lg" type="button" disabled={isScheduling || Boolean(scheduledCampaignId) || Boolean(repeatProblem(repeat))} onClick={schedule}>{isScheduling ? <><i className="spinner" /> {editingPublished ? "Saving…" : "Scheduling…"}</> : scheduledCampaignId ? (editingPublished ? "Saved" : "Scheduled") : endedWarning ? (editingPublished ? "Save anyway" : "Schedule anyway") : (editingPublished ? "Save campaign" : "Schedule campaign")}</Button></DialogFooter>
        </DialogContent>
      </Dialog> : null}
    </div>
  );
}
