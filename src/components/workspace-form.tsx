"use client";

import { useState, useTransition } from "react";
import { updateWorkspace } from "@/app/studio/workspace-actions";
import { WorkspaceMark } from "@/components/workspace-mark";
import { supportedLanguages, type SupportedLanguageCode } from "@/lib/campaign-content";
import { validLogo, type WorkspaceSettings } from "@/lib/workspace-settings";

async function resizeLogo(file: File, demo: boolean) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
    throw new Error("Choose a PNG, JPEG or WebP image up to 2 MB.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image resizing unavailable.");
    for (const size of demo ? [64, 40, 32] : [96, 64]) {
      canvas.width = canvas.height = size;
      const scale = size / Math.max(bitmap.width, bitmap.height);
      const w = bitmap.width * scale;
      const h = bitmap.height * scale;
      context.drawImage(bitmap, (size - w) / 2, (size - h) / 2, w, h);
      const logo = canvas.toDataURL("image/webp", demo ? 0.7 : 0.92);
      if (validLogo(logo) && (!demo || logo.length <= 2100)) return logo;
    }
    throw new Error("Could not resize this logo. Try a simpler image or a browser with WebP support.");
  } finally {
    bitmap.close();
  }
}

type Props = { tenantId: string; initial: WorkspaceSettings; timezones: string[]; demo: boolean };

export function WorkspaceForm({ tenantId, initial, timezones, demo }: Props) {
  const [fields, setFields] = useState(initial);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [pending, startSaving] = useTransition();
  const dirty = fields.name !== initial.name || fields.logo !== initial.logo ||
    fields.timezone !== initial.timezone || fields.defaultLanguageCode !== initial.defaultLanguageCode;

  function change(update: Partial<WorkspaceSettings>) {
    setFields((value) => ({ ...value, ...update }));
    setError("");
    setSaved(false);
  }

  async function chooseLogo(file?: File) {
    if (!file) return;
    setProcessing(true);
    setSaved(false);
    try {
      change({ logo: await resizeLogo(file, demo) });
    } catch (issue) {
      setError(issue instanceof Error && !(issue instanceof DOMException) ? issue.message : "Could not read this image. Choose another file.");
    } finally {
      setProcessing(false);
    }
  }

  function save() {
    setError("");
    setSaved(false);
    startSaving(async () => {
      try {
        const message = await updateWorkspace(tenantId, fields);
        if (message) setError(message);
        else {
          setFields({ ...fields, name: fields.name.trim() });
          setSaved(true);
        }
      } catch {
        setError("Could not save changes. Check your connection and try again.");
      }
    });
  }

  return <form className="workspace-form panel" onSubmit={(event) => { event.preventDefault(); save(); }}>
    <fieldset disabled={pending || processing}>
      <legend>Organization</legend>
      <div className="workspace-logo-row">
        <WorkspaceMark name={fields.name} logo={fields.logo} />
        <div>
          <label className="button button--secondary">
            {processing ? "Preparing…" : fields.logo ? "Change logo" : "Choose logo"}
            <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => {
              void chooseLogo(event.target.files?.[0]);
              event.target.value = "";
            }} />
          </label>
          {fields.logo && <button className="text-button" type="button" onClick={() => change({ logo: null })}>Remove logo</button>}
          <p>PNG, JPEG or WebP, up to 2 MB. A square image works best.</p>
        </div>
      </div>
      <label className="large-field">Organization name
        <input required minLength={2} maxLength={120} value={fields.name} onChange={(e) => change({ name: e.target.value })} />
      </label>
    </fieldset>
    <fieldset disabled={pending || processing}>
      <legend>Campaign defaults</legend>
      <p>New announcements start in this language. The timezone also applies to new media schedules and screens without an override. Existing campaigns keep their schedules.</p>
      <div className="field-row">
        <label>Timezone
          <select value={fields.timezone} onChange={(e) => change({ timezone: e.target.value })}>
            {timezones.map((zone) => <option key={zone} value={zone}>{zone.replaceAll("_", " ")}</option>)}
          </select>
        </label>
        <label>Default language
          <select value={fields.defaultLanguageCode} onChange={(e) => change({ defaultLanguageCode: e.target.value as SupportedLanguageCode })}>
            {Object.entries(supportedLanguages).map(([code, label]) => <option value={code} key={code}>{label}</option>)}
          </select>
        </label>
      </div>
    </fieldset>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="workspace-save">
      <span role="status">{saved ? demo ? "Saved in this demo." : "Workspace settings saved." : ""}</span>
      <button type="button" className="text-button" disabled={!dirty || pending || processing} onClick={() => change(initial)}>Discard changes</button>
      <button className="button button--primary" disabled={!dirty || pending || processing}>{pending ? "Saving…" : "Save changes"}</button>
    </div>
  </form>;
}
