"use client";

import { useState } from "react";
import { RemoveDialog } from "@/components/remove-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ManageableRole, StudioMember } from "@/lib/team-members";

const roleDescription: Record<StudioMember["role"], string> = {
  owner: "Protected workspace owner",
  admin: "Users, screens, and publishing",
  editor: "Drafts, media, and ordering",
  viewer: "Read-only access",
};

export function TeamMemberList({ tenantId, initialMembers }: { tenantId: string; initialMembers: StudioMember[] }) {
  const [members, setMembers] = useState(initialMembers);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function changeRole(memberId: string, role: ManageableRole) {
    setSavingId(memberId);
    setMessage("");
    try {
      const response = await fetch(`/api/members/${memberId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId, role }),
      });
      const result = await response.json().catch(() => null) as { member?: { id: string; role: ManageableRole }; error?: string } | null;
      if (!response.ok || !result?.member) throw new Error(result?.error ?? "The role could not be changed.");
      setMembers((current) => current.map((member) => member.id === memberId ? { ...member, role: result.member!.role } : member));
      setMessage("Role updated.");
    } catch (issue) {
      setMessage(issue instanceof Error ? issue.message : "The role could not be changed.");
    } finally {
      setSavingId(null);
    }
  }

  return <section className="team-panel" aria-labelledby="team-list-title">
    <div className="panel-heading"><div><h2 id="team-list-title">Team members</h2></div><span>{members.length} member{members.length === 1 ? "" : "s"}</span></div>
    <div className="team-list">
      {members.map((member) => <article className="team-member-row" key={member.id}>
        <div className="member-avatar" aria-hidden="true">{member.name.slice(0, 2).toUpperCase()}</div>
        <div className="member-identity"><div><strong>{member.name}</strong>{member.isCurrentUser ? <span>You</span> : null}</div><small>{member.email}</small></div>
        <span className={`member-status member-status--${member.status}`}>{member.status === "active" ? "Active" : "Invitation sent"}</span>
        <div className="member-role-control">
          {member.role === "owner" || member.isCurrentUser ? <><strong>{member.role}</strong><small>{roleDescription[member.role]}</small></> : <><Select value={member.role} disabled={savingId === member.id} onValueChange={(value) => changeRole(member.id, value as ManageableRole)}><SelectTrigger aria-label={`Role for ${member.name}`} className="member-role-select"><SelectValue /></SelectTrigger><SelectContent alignItemWithTrigger={false}><SelectItem value="admin">Admin</SelectItem><SelectItem value="editor">Editor</SelectItem><SelectItem value="viewer">Viewer</SelectItem></SelectContent></Select><small>{savingId === member.id ? "Saving…" : roleDescription[member.role]}</small><RemoveDialog label="Remove" ariaLabel={`Remove ${member.name}`} className="text-button" title={`Remove ${member.name}?`} description={`${member.email} loses access to this workspace right away. Their campaigns and uploads stay. You can invite them again later.`} url={`/api/members/${member.id}`} body={{ tenantId }} /></>}
        </div>
      </article>)}
    </div>
    <p className="team-update-status" role="status" aria-live="polite">{message}</p>
  </section>;
}
