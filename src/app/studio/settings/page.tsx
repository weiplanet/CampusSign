import { redirect } from "next/navigation";
import { StudioShell } from "@/components/studio-shell";
import { WorkspaceForm } from "@/components/workspace-form";
import { getWorkspace } from "@/lib/workspace";

export const metadata = { title: "Workspace settings" };

export default async function SettingsPage() {
  const { tenantId, configured, settings, canManage } = await getWorkspace();
  if (!canManage) redirect("/studio");
  const zones = [...new Set(["UTC", settings.timezone, ...Intl.supportedValuesOf("timeZone")])].sort();
  return <StudioShell active="settings" canManageUsers>
    <header className="page-header management-header">
      <div><h1>Workspace settings</h1><p>Manage how your organization appears in Studio and set defaults for new campaigns.</p></div>
    </header>
    <WorkspaceForm key={tenantId} tenantId={tenantId} initial={settings} timezones={zones} demo={!configured} />
  </StudioShell>;
}
