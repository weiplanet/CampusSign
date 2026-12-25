"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { CampaignContent } from "@/lib/campaign-content";

export function SaveTemplateDialog({ tenantId, content }: { tenantId: string; content: CampaignContent }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();
  const isWritten = content.copyBlocks.every((block) => block.headline.trim() && block.body.trim());

  function changeOpen(nextOpen: boolean) {
    if (isPending) return;
    if (nextOpen) setName(content.title);
    setError(null);
    setSaved(false);
    setOpen(nextOpen);
  }

  function save() {
    setError(null);
    startTransition(async () => {
      try {
        const { urgency, displayDurationSeconds, copyBlocks } = content;
        const response = await fetch("/api/templates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tenantId, template: { name, urgency, displayDurationSeconds, copyBlocks } }),
        });
        const result = await response.json().catch(() => null) as { error?: string } | null;
        if (!response.ok) throw new Error(result?.error ?? "The template could not be saved. Try again.");
        setSaved(true);
        router.refresh();
      } catch (issue) {
        setError(issue instanceof Error ? issue.message : "The template could not be saved. Try again.");
      }
    });
  }

  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger disabled={!isWritten} render={<button className="button button--secondary" type="button" />}>Save as template</DialogTrigger>
    <DialogContent showCloseButton={!isPending}>
      <DialogHeader>
        <DialogTitle>{saved ? "Template saved" : "Save as template"}</DialogTitle>
        <DialogDescription>{saved
          ? "Choose it the next time you create an announcement."
          : "Keeps the wording in every language, the priority and the display time. Dates and screens are not saved."}</DialogDescription>
      </DialogHeader>
      {saved ? null : <Field><FieldLabel htmlFor="template-name">Template name</FieldLabel><Input id="template-name" value={name} maxLength={100} onChange={(event) => setName(event.target.value)} /></Field>}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <DialogFooter>
        {saved ? <Button onClick={() => changeOpen(false)}>Done</Button> : <>
          <Button variant="outline" disabled={isPending} onClick={() => changeOpen(false)}>Cancel</Button>
          <Button disabled={isPending || !name.trim()} onClick={save}>{isPending ? "Saving…" : "Save template"}</Button>
        </>}
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
