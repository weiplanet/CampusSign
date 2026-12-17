"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { UserAdd01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function InviteMemberDialog({ tenantId, enabled }: { tenantId: string; enabled: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<"editor" | "viewer">("editor");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function inviteMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSending(true);
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId, email: form.get("email"), role }),
      });
      const result = await response.json().catch(() => null) as { member?: { id: string }; error?: string } | null;
      if (!response.ok || !result?.member) throw new Error(result?.error ?? "The invitation could not be sent.");

      setOpen(false);
      router.refresh();
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "The invitation could not be sent.");
    } finally {
      setSending(false);
    }
  }

  return <Dialog open={open} onOpenChange={(nextOpen) => { if (!sending) { setOpen(nextOpen); setError(null); } }}>
    <DialogTrigger disabled={!enabled} title={enabled ? undefined : "Invitations are not available yet. Ask your workspace owner to finish setup."} render={<button className="button button--primary" type="button" />}>
      <AppIcon icon={UserAdd01Icon} size={16} /> Invite user
    </DialogTrigger>
    <DialogContent className="add-screen-dialog" showCloseButton={!sending}>
      <DialogHeader className="add-screen-heading">
        
        <DialogTitle>Invite a team member</DialogTitle>
        <DialogDescription>Add an existing account or send a secure invitation with editor or read-only access.</DialogDescription>
      </DialogHeader>
      <form onSubmit={inviteMember}>
        <FieldGroup className="add-screen-fields">
          <Field>
            <FieldLabel htmlFor="member-email">Email address</FieldLabel>
            <Input id="member-email" name="email" type="email" maxLength={254} required autoFocus autoComplete="email" placeholder="colleague@school.ca" />
          </Field>
          <Field>
            <FieldLabel htmlFor="member-role">Starting role</FieldLabel>
            <Select value={role} onValueChange={(value) => setRole(value as "editor" | "viewer")}>
              <SelectTrigger id="member-role" className="add-screen-select"><SelectValue /></SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectItem value="editor">Editor</SelectItem>
                <SelectItem value="viewer">Viewer</SelectItem>
              </SelectContent>
            </Select>
            <FieldDescription>Editors prepare campaigns and media. Viewers have read-only access.</FieldDescription>
          </Field>
          <FieldError>{error}</FieldError>
        </FieldGroup>
        <DialogFooter className="add-screen-actions">
          <Button variant="outline" size="lg" type="button" disabled={sending} onClick={() => setOpen(false)}>Cancel</Button>
          <Button className="async-action" size="lg" type="submit" disabled={sending}>{sending ? <><i className="spinner" /> Adding user…</> : "Add user"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
