import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { InviteMemberDialog } from "@/components/invite-member-dialog";
import { StudioShell } from "@/components/studio-shell";
import { TeamMemberList } from "@/components/team-member-list";
import { getWorkspace } from "@/lib/workspace";
import { getStudioMembers } from "@/lib/team-members";

export const metadata: Metadata = { title: "Users" };
export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const { tenantId, configured, canManage } = await getWorkspace();
  if (!configured || !canManage) redirect("/studio");
  const { members, invitesConfigured, error } = await getStudioMembers(tenantId);
  const pendingCount = members.filter((member) => member.status === "invited").length;
  const elevatedCount = members.filter((member) => member.role === "owner" || member.role === "admin").length;

  return <StudioShell active="users" canManageUsers={canManage}>
    <header className="page-header management-header"><div><h1>Users</h1><p>Invite staff and keep each person’s access aligned with their responsibilities.</p></div><InviteMemberDialog tenantId={tenantId} enabled={invitesConfigured && canManage} /></header>
    {error ? <div className="campaign-load-error" role="alert"><strong>Users unavailable</strong><p>{error}</p></div> : <>
      {!invitesConfigured ? <div className="notice notice--demo"><strong>Invitations are not available yet</strong><span>Your workspace owner needs to finish setup before new people can be invited. You can still change the roles of existing members.</span></div> : null}
      {members.length ? <section className="management-summary" aria-label="User summary"><div><strong>{members.length}</strong><span>Total members</span></div><div><strong>{elevatedCount}</strong><span>Owners and admins</span></div><div><strong>{pendingCount}</strong><span>Pending invitations</span></div></section> : null}
      <TeamMemberList key={members.map((member) => member.id).join()} tenantId={tenantId} initialMembers={members} />
    </>}
  </StudioShell>;
}
