import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { selectWorkspace } from "@/app/studio/workspace-actions";
import { memberships } from "@/lib/workspace";

export const metadata = { title: "Choose workspace" };

export default async function WorkspacesPage() {
  const result = await memberships();
  if (!result) redirect("/studio");
  return <main className="workspace-picker panel">
    <h1>{result.rows.length ? "Choose a workspace" : "Workspace unavailable"}</h1>
    {result.error ? <p role="alert">Could not load your workspaces. Refresh to try again.</p> :
      !result.rows.length ? <p>Ask your school administrator to invite this account, or sign in with another account.</p> :
      <form action={selectWorkspace}>
        {result.rows.map((row) => <button key={row.tenant_id} name="tenantId" value={row.tenant_id} className="button button--secondary">
          {row.tenants.name} · {row.role}
        </button>)}
      </form>}
    <form action={signOut}><button className="text-button">Sign out</button></form>
  </main>;
}
