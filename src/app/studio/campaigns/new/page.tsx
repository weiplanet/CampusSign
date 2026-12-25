import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { StudioShell } from "@/components/studio-shell";
import { CampaignComposer } from "@/components/campaign-composer";
import { getNoticeTemplates, getStudioScreens } from "@/lib/studio-data";
import { getWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "New announcement" };

export default async function NewCampaignPage() {
  const access = await getWorkspace();
  const { tenantId, settings } = access;
  if (access.configured && !["owner", "admin", "editor"].includes(access.role ?? "")) redirect("/studio/campaigns");
  const [{ screens, error }, { templates, error: templatesError }] = await Promise.all([getStudioScreens(tenantId), getNoticeTemplates(tenantId)]);

  return (
    <StudioShell active="campaigns" canManageUsers={access.role === "owner" || access.role === "admin"}>
      <header className="composer-header">
        <div><Link href="/studio/campaigns" className="back-link"><AppIcon icon={ArrowLeft01Icon} size={14} />Campaigns</Link><h1>What does your campus need to know?</h1><p>Write the headline and screen copy for each language, then choose the displays it reaches.</p></div>
        <span className="draft-badge">Draft not saved</span>
      </header>

      {error ? (
        <div className="campaign-load-error" role="alert">
          <strong>Screens unavailable</strong>
          <p>{error}</p>
        </div>
      ) : (
        <CampaignComposer tenantId={tenantId} screens={screens} timezone={settings.timezone} defaultLanguageCode={settings.defaultLanguageCode} templates={templates} templatesError={templatesError} canDeleteTemplates={access.role === "owner" || access.role === "admin"} />
      )}
    </StudioShell>
  );
}
