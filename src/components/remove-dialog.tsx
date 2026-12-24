"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

type RemoveDialogProps = {
  label: string;
  /** Spoken label when several identical buttons share a page. */
  ariaLabel?: string;
  className: string;
  title: string;
  description: string;
  url: string;
  body: Record<string, string>;
  /** Where to go once the current page no longer exists. */
  redirectTo?: string;
};

export function RemoveDialog({ label, ariaLabel, className, title, description, url, body, redirectTo }: RemoveDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function remove() {
    setError(null);
    startTransition(async () => {
      try {
        const response = await fetch(url, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const result = await response.json().catch(() => null) as { error?: string } | null;
        if (!response.ok) throw new Error(result?.error ?? "This could not be removed. Try again.");
        setOpen(false);
        if (redirectTo) router.replace(redirectTo);
        router.refresh();
      } catch (issue) {
        setError(issue instanceof Error ? issue.message : "This could not be removed. Try again.");
      }
    });
  }

  return <Dialog open={open} onOpenChange={(nextOpen) => { if (!isPending) { setOpen(nextOpen); setError(null); } }}>
    <DialogTrigger disabled={isPending} render={<button className={className} type="button" aria-label={ariaLabel} />}>{label}</DialogTrigger>
    <DialogContent showCloseButton={!isPending}>
      <DialogHeader>
        <DialogTitle className="wrap-anywhere">{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <DialogFooter>
        <Button variant="outline" disabled={isPending} onClick={() => setOpen(false)}>Cancel</Button>
        <Button variant="destructive" disabled={isPending} onClick={remove}>{isPending ? "Removing…" : label}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
