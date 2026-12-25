"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Screen } from "@/lib/demo-data";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { TimeZoneOptions } from "@/components/time-zone-options";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type EditScreenDialogProps = {
  screen: Screen;
  tenantId: string;
  workspaceTimezone: string;
};

export function EditScreenDialog({ screen, tenantId, workspaceTimezone }: EditScreenDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [orientation, setOrientation] = useState(screen.orientation);
  const [error, setError] = useState<string | null>(null);
  const phones = screen.phoneSlug !== null;
  const [isSaving, setIsSaving] = useState(false);

  async function updateScreen(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSaving(true);

    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch("/api/screens", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          screenId: screen.id,
          name: form.get("name"),
          campus: form.get("campus"),
          ...(phones
            ? { location: screen.location, orientation: screen.orientation, tags: screen.tags }
            : { location: form.get("location"), orientation, tags: String(form.get("tags") ?? "").split(",") }),
          timezone: form.get("timezone"),
        }),
      });
      const result = await response.json().catch(() => null) as { screen?: { id: string }; error?: string } | null;

      if (!response.ok || !result?.screen) {
        setError(result?.error ?? "The screen could not be updated. Try again.");
        setIsSaving(false);
        return;
      }

      setOpen(false);
      setIsSaving(false);
      router.refresh();
    } catch {
      setError("The screen could not be updated. Check your connection and try again.");
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!isSaving) { setOpen(nextOpen); setError(null); } }}>
      <DialogTrigger render={<button className="button button--quiet" type="button" />}>Edit details</DialogTrigger>
      <DialogContent className="add-screen-dialog" showCloseButton={!isSaving}>
        <DialogHeader className="add-screen-heading">
          
          <DialogTitle>Edit screen details</DialogTitle>
          <DialogDescription>{phones ? "Update the name and school shown on this phone page. Its link stays the same." : "Update the name, placement, orientation, and targeting tags for this screen."}</DialogDescription>
        </DialogHeader>
        <form onSubmit={updateScreen}>
          <FieldGroup className="add-screen-fields">
            <Field>
              <FieldLabel htmlFor={`screen-name-${screen.id}`}>Screen name</FieldLabel>
              <Input id={`screen-name-${screen.id}`} name="name" defaultValue={screen.name} minLength={2} maxLength={100} required autoFocus />
            </Field>
            <div className="add-screen-field-row">
              <Field>
                <FieldLabel htmlFor={`screen-campus-${screen.id}`}>Campus</FieldLabel>
                <Input id={`screen-campus-${screen.id}`} name="campus" defaultValue={screen.campus} minLength={2} maxLength={100} required />
              </Field>
              {phones ? null : <Field>
                <FieldLabel htmlFor={`screen-location-${screen.id}`}>Location</FieldLabel>
                <Input id={`screen-location-${screen.id}`} name="location" defaultValue={screen.location} maxLength={120} />
              </Field>}
            </div>
            {phones ? null : <><Field>
              <FieldLabel htmlFor={`screen-orientation-${screen.id}`}>Orientation</FieldLabel>
              <Select value={orientation} onValueChange={(value) => setOrientation(value as Screen["orientation"])}>
                <SelectTrigger id={`screen-orientation-${screen.id}`} className="add-screen-select"><SelectValue /></SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  <SelectItem value="landscape">Landscape</SelectItem>
                  <SelectItem value="portrait">Portrait</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor={`screen-tags-${screen.id}`}>Tags</FieldLabel>
              <Input id={`screen-tags-${screen.id}`} name="tags" defaultValue={screen.tags.join(", ")} />
              <FieldDescription>Separate tags with commas. Use up to 10. Screens that share a tag can be chosen together.</FieldDescription>
            </Field></>}
            <Field>
              <FieldLabel htmlFor={`screen-timezone-${screen.id}`}>Local timezone</FieldLabel>
              <Input id={`screen-timezone-${screen.id}`} name="timezone" list="screen-timezone-options" defaultValue={screen.timezone ?? ""} placeholder={workspaceTimezone} maxLength={60} />
              <FieldDescription>Schedule times for this screen are shown in its own timezone. Leave blank to follow the workspace, {workspaceTimezone}.</FieldDescription>
              <TimeZoneOptions />
            </Field>
            <FieldError>{error}</FieldError>
          </FieldGroup>
          <DialogFooter className="add-screen-actions">
            <Button variant="outline" size="lg" type="button" disabled={isSaving} onClick={() => setOpen(false)}>Cancel</Button>
            <Button className="async-action" size="lg" type="submit" disabled={isSaving}>
              {isSaving ? <><i className="spinner" /> Saving…</> : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
