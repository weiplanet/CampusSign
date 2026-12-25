import type { Metadata } from "next";
import Link from "next/link";
import { Add01Icon, ArrowRight01Icon, FolderLibraryIcon, Megaphone01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { MediaLibrary } from "@/components/media-library";
import { StudioShell } from "@/components/studio-shell";
import { campaignDisplayState, campaignReach, campaignReachNote, formatCampaignTime } from "@/lib/campaign-display";
import { getEditableMediaCampaign, getMediaLibraryData } from "@/lib/media-data";
import { getStudioCampaigns, getStudioScreens } from "@/lib/studio-data";
import { getWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Campaigns" };
export const dynamic = "force-dynamic";

type CampaignsPageProps = {
  searchParams: Promise<{ view?: string; campaign?: string }>;
};

export default async function CampaignsPage({ searchParams }: CampaignsPageProps) {
  const { view, campaign: campaignId } = await searchParams;
  const access = await getWorkspace();
  const { tenantId, settings } = access;
  const [{ campaigns, error }, mediaData, editableMedia, { screens }] = await Promise.all([
    getStudioCampaigns(tenantId, 50),
    getMediaLibraryData(tenantId),
    campaignId ? getEditableMediaCampaign(tenantId, campaignId) : Promise.resolve({ campaign: null, error: null }),
    getStudioScreens(tenantId),
  ]);
  const now = new Date();
  const liveCount = campaigns.filter((campaign) => campaignDisplayState(campaign, now).key === "live").length;
  const scheduledCount = campaigns.filter((campaign) => campaignDisplayState(campaign, now).key === "scheduled").length;
  const showingLibrary = view === "library";
  const canUpload = ["owner", "admin", "editor"].includes(mediaData.role ?? "");
  const canSchedule = !mediaData.configured || mediaData.role === "owner" || mediaData.role === "admin";
  const canCreate = access.role === "owner" || access.role === "admin" || access.role === "editor";
  const readOnly = access.configured && access.role === "viewer";

  return (
    <StudioShell active="campaigns" readOnly={readOnly} canManageUsers={access.role === "owner" || access.role === "admin"}>
      <header className="page-header management-header">
        <div><h1>Campaigns</h1><p>Create announcements, schedule approved media, and manage what appears on every screen.</p></div>
        <div className="campaign-header-actions"><Link className="button button--secondary" href="/studio/campaigns?view=library"><AppIcon icon={FolderLibraryIcon} size={16} />{readOnly ? "View media" : "Use media"}</Link>{canCreate ? <Link className="button button--primary" href="/studio/campaigns/new"><AppIcon icon={Add01Icon} size={16} />Create announcement</Link> : null}</div>
      </header>

      <nav className="campaign-view-switcher" aria-label="Campaign content">
        <Link className={showingLibrary ? "campaign-view-tab" : "campaign-view-tab is-active"} href="/studio/campaigns" aria-current={showingLibrary ? undefined : "page"}><AppIcon icon={Megaphone01Icon} size={17} /><span>Campaigns</span><small>{campaigns.length}</small></Link>
        <Link className={showingLibrary ? "campaign-view-tab is-active" : "campaign-view-tab"} href="/studio/campaigns?view=library" aria-current={showingLibrary ? "page" : undefined}><AppIcon icon={FolderLibraryIcon} size={17} /><span>Media library</span><small>{mediaData.assets.length}</small></Link>
      </nav>

      <div className="campaign-view-content">
        {showingLibrary ? (
          mediaData.error || editableMedia.error ? <div className="campaign-load-error" role="alert"><strong>Library unavailable</strong><p>{mediaData.error ?? editableMedia.error}</p></div> : <MediaLibrary key={editableMedia.campaign?.id ?? "library"} assets={mediaData.assets} screens={mediaData.screens} tenantId={tenantId} defaultTimezone={settings.timezone} configured={mediaData.configured} canUpload={canUpload} canSchedule={canSchedule} canDelete={mediaData.role === "owner" || mediaData.role === "admin"} initialCampaign={showingLibrary ? editableMedia.campaign : null} />
        ) : (
          <>
            {campaigns.length ? <section className="management-summary" aria-label="Campaign summary"><div><strong>{campaigns.length}</strong><span>Total campaigns</span></div><div><strong>{liveCount}</strong><span>Broadcasting now</span></div><div><strong>{scheduledCount}</strong><span>Scheduled</span></div></section> : null}
            <section className="panel management-panel">
              <div className="panel-heading"><div><h2>Most recently changed</h2>{campaigns.length ? <p className="panel-note">Times shown in {settings.timezone}</p> : null}</div><span>{campaigns.length} records</span></div>
              {error ? <div className="campaign-load-error" role="alert"><strong>Campaigns unavailable</strong><p>{error}</p></div> : campaigns.length ? <div className="campaign-list campaign-list--large">{campaigns.map((campaign) => { const state = campaignDisplayState(campaign, now); const reachNote = campaignReachNote(campaignReach(campaign, screens, now)); return <Link className="campaign-row" href={campaign.isMedia ? `/studio/campaigns?view=library&campaign=${campaign.id}` : `/studio/campaigns/${campaign.id}`} key={campaign.id}><span className={`campaign-state-rail campaign-state-rail--${state.key}`} aria-hidden="true" /><div className="campaign-copy"><div><strong>{campaign.title}</strong><span className={`campaign-state campaign-state--${state.key}`}>{state.label}</span></div><small>{formatCampaignTime(campaign, settings.timezone)}</small>{reachNote ? <p className="campaign-reach">{reachNote}</p> : null}<p>{campaign.urgency === "standby" ? "Standby · " : ""}{campaign.targetCount} screen{campaign.targetCount === 1 ? "" : "s"} · {campaign.isMedia ? "Media" : `${campaign.languageCount} language${campaign.languageCount === 1 ? "" : "s"}`}</p></div><span className="campaign-open"><AppIcon icon={ArrowRight01Icon} size={14} /></span></Link>; })}</div> : <div className="empty-campaign"><div className="empty-signal" aria-hidden="true"><i /><i /><i /></div><p>{canCreate ? "No campaigns yet. Create a plain-language announcement or schedule approved media to begin." : "No campaigns are available to view yet."}</p>{canCreate ? <Link href="/studio/campaigns/new">Create an announcement <AppIcon icon={ArrowRight01Icon} size={14} /></Link> : null}</div>}
            </section>
          </>
        )}
      </div>
    </StudioShell>
  );
}
