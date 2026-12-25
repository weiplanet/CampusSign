"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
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
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TimeZoneOptions } from "@/components/time-zone-options";
import { suggestPhoneSlug } from "@/lib/phone-notices";

type AddScreenDialogProps = {
  tenantId: string;
  canCreate: boolean;
  configured: boolean;
  workspaceTimezone: string;
};

export function AddScreenDialog({ tenantId, canCreate, configured, workspaceTimezone }: AddScreenDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [orientation, setOrientation] = useState<"landscape" | "portrait">("landscape");
  const [kind, setKind] = useState<"tv" | "phones">("tv");
  // Follows the campus name until someone types their own.
  const [slug, setSlug] = useState<string | null>(null);
  const [campus, setCampus] = useState("");
  const phones = kind === "phones";
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const disabledReason = !configured
    ? "This demo workspace cannot add screens."
    : !canCreate
      ? "Only owners and admins can add screens."
      : undefined;

  async function createScreen(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsCreating(true);

    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch("/api/screens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          name: form.get("name"),
          campus: form.get("campus"),
          ...(phones
            ? { location: "Phone page", orientation: "portrait", tags: ["Phones"], phoneSlug: slug ?? suggestPhoneSlug(campus) }
            : { location: form.get("location"), orientation, tags: String(form.get("tags") ?? "").split(",") }),
          timezone: form.get("timezone"),
        }),
      });
      const result = await response.json().catch(() => null) as { screen?: { id: string }; error?: string } | null;

      if (!response.ok || !result?.screen) {
        setError(result?.error ?? "The screen could not be added. Try again.");
        setIsCreating(false);
        return;
      }

      setOpen(false);
      setIsCreating(false);
      router.replace("/studio/screens");
      router.refresh();
    } catch {
      setError("The screen could not be added. Check your connection and try again.");
      setIsCreating(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!isCreating) { setOpen(nextOpen); setError(null); setKind("tv"); setCampus(""); setSlug(null); } }}>
      <DialogTrigger
        disabled={Boolean(disabledReason)}
        title={disabledReason}
        render={<button className="button button--primary" type="button" />}
      >
        <AppIcon icon={Add01Icon} size={16} /> Add screen
      </DialogTrigger>
      <DialogContent className="add-screen-dialog" showCloseButton={!isCreating}>
        <DialogHeader className="add-screen-heading">
          
          <DialogTitle>Add a new screen</DialogTitle>
          <DialogDescription>{phones ? "One public page per school, with a link and QR code for students. Only notices you publish to it appear there." : "Create its profile now. A ready-to-use rotation is added automatically."}</DialogDescription>
        </DialogHeader>
        <form onSubmit={createScreen}>
          <FieldGroup className="add-screen-fields">
            <Field>
              <FieldLabel htmlFor="screen-kind">Type</FieldLabel>
              <Select value={kind} onValueChange={(value) => setKind(value as "tv" | "phones")}>
                <SelectTrigger id="screen-kind" className="add-screen-select"><SelectValue>{(value) => value === "phones" ? "Student phones" : "TV or display"}</SelectValue></SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  <SelectItem value="tv">TV or display</SelectItem>
                  <SelectItem value="phones">Student phones</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field key={kind}>
              <FieldLabel htmlFor="screen-name">Screen name</FieldLabel>
              <Input id="screen-name" name="name" minLength={2} maxLength={100} required autoFocus placeholder="Main entrance" defaultValue={phones ? "Student phones" : ""} />
            </Field>
            <div className="add-screen-field-row">
              <Field>
                <FieldLabel htmlFor="screen-campus">{phones ? "School or campus" : "Campus"}</FieldLabel>
                <Input id="screen-campus" name="campus" minLength={2} maxLength={100} required placeholder="Vancouver" value={campus} onChange={(event) => setCampus(event.target.value)} />
              </Field>
              {phones ? <Field>
                <FieldLabel htmlFor="screen-slug">Link name</FieldLabel>
                <Input id="screen-slug" minLength={3} maxLength={40} pattern="[a-z0-9][a-z0-9\-]*[a-z0-9]" title="Lowercase letters, numbers and hyphens" autoCapitalize="none" spellCheck={false} required placeholder="cedar-heights" value={slug ?? suggestPhoneSlug(campus)} onChange={(event) => setSlug(event.target.value.toLowerCase())} />
                <FieldDescription>The end of the web address. It cannot be changed later.</FieldDescription>
              </Field> : <Field>
                <FieldLabel htmlFor="screen-location">Location</FieldLabel>
                <Input id="screen-location" name="location" maxLength={120} placeholder="North lobby" />
              </Field>}
            </div>
            {phones ? null : <><Field>
              <FieldLabel htmlFor="screen-orientation">Orientation</FieldLabel>
              <Select value={orientation} onValueChange={(value) => setOrientation(value as "landscape" | "portrait")}>
                <SelectTrigger id="screen-orientation" className="add-screen-select"><SelectValue /></SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  <SelectItem value="landscape">Landscape</SelectItem>
                  <SelectItem value="portrait">Portrait</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="screen-tags">Tags</FieldLabel>
              <Input id="screen-tags" name="tags" placeholder="Public, Entrance, Students" />
              <FieldDescription>Separate tags with commas. Use up to 10. Screens that share a tag can be chosen together.</FieldDescription>
            </Field></>}
            <Field>
              <FieldLabel htmlFor="screen-timezone">Local timezone</FieldLabel>
              <Input id="screen-timezone" name="timezone" list="screen-timezone-options" placeholder={workspaceTimezone} maxLength={60} />
              <FieldDescription>Leave blank to follow the workspace, {workspaceTimezone}.</FieldDescription>
              <TimeZoneOptions />
            </Field>
            <FieldError>{error}</FieldError>
          </FieldGroup>
          <DialogFooter className="add-screen-actions">
            <Button variant="outline" size="lg" type="button" disabled={isCreating} onClick={() => setOpen(false)}>Cancel</Button>
            <Button className="async-action" size="lg" type="submit" disabled={isCreating}>
              {isCreating ? <><i className="spinner" /> Adding screen…</> : "Add screen"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
