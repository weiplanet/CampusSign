import type { Metadata } from "next";
import { ViewIcon } from "@hugeicons/core-free-icons";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppIcon } from "@/components/app-icon";
import { CampaignActions } from "@/components/campaign-actions";
import { CampaignEditor } from "@/components/campaign-editor";
import { StudioShell } from "@/components/studio-shell";
import { campaignDisplayState } from "@/lib/campaign-display";
import { getCampaignDetail } from "@/lib/studio-data";
import { getWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Edit campaign" };
export const dynamic = "force-dynamic";

export default async function CampaignDetailPage({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  const { tenantId } = await getWorkspace();
  const { campaign, error } = await getCampaignDetail(tenantId, campaignId);
  if (!campaign && !error) notFound();
  const state = campaign ? campaignDisplayState({ status: campaign.status, startsAt: campaign.content.startsAt, endsAt: campaign.content.endsAt }, new Date()) : null;

  return (
    <StudioShell active="campaigns" readOnly={campaign ? !campaign.canEdit : false} canManageUsers={campaign?.canManageUsers ?? false}>
      <header className="composer-header"><div><h1>{campaign?.content.title ?? "Campaign unavailable"}</h1><p>{campaign ? campaign.canEdit ? campaign.status === "published" ? "Edit the campaign, then publish the changes when they are ready." : "Update this campaign and save it without publishing, or approve it when ready." : "View the campaign payload, targets, and schedule." : error}</p></div>{campaign ? <div className="campaign-detail-actions"><span className="draft-badge">{state?.label}</span><Link className="button button--secondary" href={`/studio/campaigns/${campaign.id}/preview`} target="_blank"><AppIcon icon={ViewIcon} size={16} />Preview</Link><CampaignActions campaignId={campaign.id} title={campaign.content.title} onScreens={state?.key === "live" || state?.key === "scheduled"} canDuplicate={campaign.canEdit} canManage={campaign.canPublish} /></div> : null}</header>
      {campaign ? <CampaignEditor tenantId={tenantId} campaignId={campaign.id} initialContent={campaign.content} initialScreenIds={campaign.selectedScreenIds} status={campaign.status} stateLabel={state?.label ?? ""} screens={campaign.screens} canEdit={campaign.canEdit} canPublish={campaign.canPublish} /> : <div className="campaign-load-error" role="alert"><strong>Campaign could not be opened</strong><p>{error}</p></div>}
    </StudioShell>
  );
}
