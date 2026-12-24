"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type CampaignActionsProps = {
  campaignId: string;
  title: string;
  /** Published and not yet over, so a screen is or will be showing it. */
  onScreens: boolean;
  isMedia?: boolean;
  canDuplicate?: boolean;
  /** Owners and admins. */
  canManage: boolean;
};

type Action = "duplicate" | "take-down" | "delete";

export function CampaignActions({ campaignId, title, onScreens, isMedia = false, canDuplicate = false, canManage }: CampaignActionsProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState<Exclude<Action, "duplicate"> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function ask(action: Exclude<Action, "duplicate">) {
    setError(null);
    setConfirming(action);
  }

  function run(action: Action) {
    setError(null);
    startTransition(async () => {
      try {
        const response = await fetch(action === "delete" ? `/api/campaigns/${campaignId}` : `/api/campaigns/${campaignId}/${action}`, { method: action === "delete" ? "DELETE" : "POST" });
        const body = (await response.json()) as { campaignId?: string; error?: string };
        if (!response.ok || !body.campaignId) throw new Error(body.error ?? "The campaign could not be changed.");
        setConfirming(null);
        if (action === "duplicate") router.push(`/studio/campaigns/${body.campaignId}`);
        else if (action === "delete" || isMedia) router.replace("/studio/campaigns");
        router.refresh();
      } catch (issue) {
        setError(issue instanceof Error ? issue.message : "The campaign could not be changed.");
      }
    });
  }

  const deleting = confirming === "delete";
  const message = error ? <p className="form-error" role="alert">{error}</p> : null;

  return (
    <>
      {canDuplicate ? <button className="button button--secondary" type="button" disabled={isPending} onClick={() => run("duplicate")}>Duplicate</button> : null}
      {canManage && onScreens ? <button className="button button--secondary" type="button" disabled={isPending} onClick={() => ask("take-down")}>Take down</button> : null}
      {canManage ? <button className="button button--secondary" type="button" disabled={isPending} onClick={() => ask("delete")}>Delete</button> : null}
      {confirming ? null : message}

      <Dialog open={confirming !== null} onOpenChange={(open) => { if (!open && !isPending) setConfirming(null); }}>
        <DialogContent showCloseButton={!isPending}>
          <DialogHeader>
            <DialogTitle className="wrap-anywhere">{deleting ? "Delete" : "Take down"} “{title}”?</DialogTitle>
            <DialogDescription>{deleting
              ? `${onScreens ? "This removes it from its screens and deletes it permanently." : "This deletes it permanently."} This cannot be undone.${isMedia ? " The file stays in the media library." : ""}`
              : "Connected screens stop showing it within a few seconds. It stays here as a draft, and an owner or admin can publish it again."}</DialogDescription>
          </DialogHeader>
          {message}
          <DialogFooter>
            <Button variant="outline" disabled={isPending} onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant={deleting ? "destructive" : "default"} disabled={isPending} onClick={() => run(deleting ? "delete" : "take-down")}>{isPending ? "Working…" : deleting ? "Delete permanently" : "Take down"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
