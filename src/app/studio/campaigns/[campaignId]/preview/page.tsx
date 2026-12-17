import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlayerDisplay } from "@/components/player-display";
import { buildCampaignPreviewPayload } from "@/lib/campaign-preview";
import { getCampaignDetail } from "@/lib/studio-data";
import { getWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Campaign preview" };
export const dynamic = "force-dynamic";

export default async function CampaignPreviewPage({ params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  const { tenantId } = await getWorkspace();
  const { campaign } = await getCampaignDetail(tenantId, campaignId);
  if (!campaign) notFound();

  const selectedScreen = campaign.screens.find((screen) => campaign.selectedScreenIds.includes(screen.id));
  const payload = buildCampaignPreviewPayload({ campaignId, content: campaign.content, screen: selectedScreen });

  return (
    <PlayerDisplay
      initialPayload={payload}
      mode="preview"
      screenId={payload.screen.id}
      backHref={`/studio/campaigns/${campaignId}`}
    />
  );
}
