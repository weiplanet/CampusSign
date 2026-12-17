import Link from "next/link";
import { Home01Icon, Megaphone01Icon, Settings01Icon, Tv01Icon, UserMultipleIcon } from "@hugeicons/core-free-icons";
import { getWorkspace } from "@/lib/workspace";
import { WorkspaceMark } from "@/components/workspace-mark";
import { resetDemo, signOut } from "@/app/actions";
import { demoScreenIds } from "@/lib/demo-data";
import { AppIcon } from "@/components/app-icon";

type StudioShellProps = { children: React.ReactNode; active: "overview" | "campaigns" | "screens" | "users" | "settings"; readOnly?: boolean; canManageUsers?: boolean };

const navItems = [
  { key: "overview", label: "Overview", href: "/studio", icon: Home01Icon },
  { key: "campaigns", label: "Campaigns", href: "/studio/campaigns", icon: Megaphone01Icon },
  { key: "screens", label: "Screens", href: "/studio/screens", icon: Tv01Icon },
  { key: "users", label: "Users", href: "/studio/users", icon: UserMultipleIcon, managersOnly: true },
] as const;

export async function StudioShell({ children, active, readOnly = false, canManageUsers = false }: StudioShellProps) {
  const { settings, configured, canManage, canSwitch } = await getWorkspace();
  const demo = !configured;
  return (
    <div className="studio-shell">
      <aside className="sidebar">
        <Link className="brand" href="/studio">
          <span className="brand-mark" aria-hidden="true">C</span>
          <span>CampusSign</span>
        </Link>
        <nav aria-label="Primary navigation">
          {navItems.filter((item) => !("managersOnly" in item) || (!demo && canManageUsers)).map((item) => (
            <Link key={item.key} className={active === item.key ? "nav-link is-active" : "nav-link"} href={item.href}>
              <span><AppIcon icon={item.icon} /></span>{item.label}
            </Link>
          ))}
          {canManage && <Link href="/studio/settings" className={active === "settings" ? "nav-link is-active" : "nav-link"}>
            <span><AppIcon icon={Settings01Icon} /></span>Settings
          </Link>}
        </nav>
        <div className="sidebar-foot">
          <div className="workspace-badge">
            <WorkspaceMark name={settings.name} logo={settings.logo} />
            <div><strong title={settings.name}>{settings.name}</strong><small>{demo ? "Demo workspace" : readOnly ? "Read-only access" : "Workspace"}</small></div>
          </div>
          {canSwitch && <Link href="/studio/workspaces" className="text-button">Switch workspace</Link>}
          <form action={signOut}><button className="text-button" type="submit">Sign out</button></form>
        </div>
      </aside>
      <main className="studio-main">
        {demo && <div className="demo-toolbar">
          <span><strong>Interactive demo</strong> · Simulated screens. Changes reset after an hour without edits.</span>
          <Link href={`/player/${demoScreenIds[0]}`} target="_blank">Watch main entrance ↗</Link>
          <form action={resetDemo}><button type="submit">Reset demo</button></form>
        </div>}
        {children}
      </main>
    </div>
  );
}
