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
          location: form.get("location"),
          orientation,
          tags: String(form.get("tags") ?? "").split(","),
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
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!isCreating) { setOpen(nextOpen); setError(null); } }}>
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
          <DialogDescription>Create its profile now. A ready-to-use rotation is added automatically.</DialogDescription>
        </DialogHeader>
        <form onSubmit={createScreen}>
          <FieldGroup className="add-screen-fields">
            <Field>
              <FieldLabel htmlFor="screen-name">Screen name</FieldLabel>
              <Input id="screen-name" name="name" minLength={2} maxLength={100} required autoFocus placeholder="Main entrance" />
            </Field>
            <div className="add-screen-field-row">
              <Field>
                <FieldLabel htmlFor="screen-campus">Campus</FieldLabel>
                <Input id="screen-campus" name="campus" minLength={2} maxLength={100} required placeholder="Vancouver" />
              </Field>
              <Field>
                <FieldLabel htmlFor="screen-location">Location</FieldLabel>
                <Input id="screen-location" name="location" maxLength={120} placeholder="North lobby" />
              </Field>
            </div>
            <Field>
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
              <FieldDescription>Separate tags with commas. Use up to 10.</FieldDescription>
            </Field>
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
