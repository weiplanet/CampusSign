import type { Metadata } from "next";
import Link from "next/link";
import { Add01Icon, ArrowRight01Icon, ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { StudioShell } from "@/components/studio-shell";
import { campaignDisplayState, campaignReach, campaignReachNote, formatCampaignTime, nextScheduledCampaign } from "@/lib/campaign-display";
import { getStudioScreenRotations } from "@/lib/screen-rotation";
import { buildWall, noticeReach, onAirNotices } from "@/lib/screen-wall";
import { screenStatusLabel } from "@/lib/screen-status";

import { getStudioCampaigns, getStudioScreens } from "@/lib/studio-data";
import { getWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

export default async function StudioPage() {
  const access = await getWorkspace();
  const { tenantId, settings } = access;
  const [{ campaigns, error }, { screens }, { rotations }] = await Promise.all([getStudioCampaigns(tenantId), getStudioScreens(tenantId), getStudioScreenRotations(tenantId)]);
  const canCreate = !access.configured || access.role === "owner" || access.role === "admin" || access.role === "editor";
  const readOnly = access.configured && access.role === "viewer";
  const now = new Date();
  const onlineCount = screens.filter((screen) => screen.status === "online").length;
  const reviewCount = campaigns.filter((campaign) => ["draft"].includes(campaign.status)).length;
  const today = new Intl.DateTimeFormat("en-CA", { weekday: "long", month: "long", day: "numeric", timeZone: settings.timezone }).format(now);
  const localHour = Number(new Intl.DateTimeFormat("en-CA", { hour: "numeric", hourCycle: "h23", timeZone: settings.timezone }).format(now));
  const greeting = localHour < 12 ? "Good morning" : localHour < 17 ? "Good afternoon" : "Good evening";
  const onAir = buildWall(screens, rotations).filter((entry) => entry.playing);
  const notices = onAirNotices(onAir);
  const darkCount = onAir.filter((entry) => entry.unseen).length;
  const nextUp = nextScheduledCampaign(campaigns, now);
  const onAirNote = onAir.length
    ? darkCount
      ? `${darkCount === 1 ? "One of these screens has" : `${darkCount} of these screens have`} stopped reporting, so the notice is reaching nobody there.`
      : `Playing now across ${new Set(onAir.map((entry) => entry.screen.campus)).size === 1 ? "one campus" : `${new Set(onAir.map((entry) => entry.screen.campus)).size} campuses`}.`
    : `${screens.length} screen${screens.length === 1 ? " is" : "s are"} connected and waiting for approved content.`;

  return (
    <StudioShell active="overview" readOnly={readOnly} canManageUsers={access.role === "owner" || access.role === "admin"}>
      <header className="page-header">
        <div><h1>{greeting}, communications team.</h1><p className="page-date">{today}</p></div>
        {canCreate ? <Link className="button button--primary" href="/studio/campaigns/new"><AppIcon icon={Add01Icon} size={16} />Create announcement</Link> : null}
      </header>

      <section className="on-air" aria-labelledby="on-air-heading">
        <div className="on-air-lead">
          <h2 id="on-air-heading">{onAir.length === 0 ? "Nothing is on air" : darkCount === onAir.length ? "Reaching nobody right now" : onAir.length === 1 ? "On one screen right now" : `On ${onAir.length} screens right now`}</h2>
          <p>{onAirNote}</p>
        </div>
        {notices.length ? (
          <ul className="on-air-list">
            {notices.slice(0, 3).map((notice) => (
              <li className={notice.entries.some((entry) => entry.unseen) ? "is-dark" : undefined} key={notice.title}>
                <strong>{notice.title}</strong>
                <small>{noticeReach(notice)}</small>
              </li>
            ))}
            {notices.length > 3 ? <li className="on-air-more"><Link href="/studio/screens">and {notices.length - 3} more notice{notices.length - 3 === 1 ? "" : "s"}</Link></li> : null}
          </ul>
        ) : (
          <p className="on-air-next">
            {nextUp
              ? <>Next up: <strong>{nextUp.title}</strong>, {formatCampaignTime(nextUp, settings.timezone)}</>
              : canCreate ? "Write an announcement and approve it to put something on the wall." : "Nothing is scheduled."}
          </p>
        )}
      </section>

      <section className="workspace-grid">
        <div className="panel campaign-panel">
          <div className="panel-heading"><div><h2>{campaigns.length ? "Recent communication" : "Nothing is broadcasting yet"}</h2>{campaigns.length ? <p className="panel-note">Times shown in {settings.timezone}</p> : null}</div><span className={reviewCount ? "status-chip status-chip--review" : "status-chip"}>{reviewCount ? `${reviewCount} awaiting review` : `${campaigns.length} total`}</span></div>
          {error ? <div className="campaign-load-error" role="alert"><strong>Campaign desk unavailable</strong><p>{error}</p></div> : campaigns.length ? (
            <div className="campaign-list">
              {campaigns.map((campaign) => {
                const state = campaignDisplayState(campaign, now);
                const reachNote = campaignReachNote(campaignReach(campaign, screens, now));
                const content = <><span className={`campaign-state-rail campaign-state-rail--${state.key}`} aria-hidden="true" /><div className="campaign-copy"><div><strong>{campaign.title}</strong><span className={`campaign-state campaign-state--${state.key}`}>{state.label}</span></div><small>{formatCampaignTime(campaign, settings.timezone)}</small>{reachNote ? <p className="campaign-reach">{reachNote}</p> : null}<p>{campaign.urgency === "standby" ? "Standby · " : ""}{campaign.targetCount} screen{campaign.targetCount === 1 ? "" : "s"} · {campaign.isMedia ? "Media" : `${campaign.languageCount} language${campaign.languageCount === 1 ? "" : "s"}`}</p></div><span className="campaign-open"><AppIcon icon={campaign.firstScreenId && state.key === "live" ? ArrowUpRight01Icon : ArrowRight01Icon} size={14} /></span></>;
                return <Link className="campaign-row" href={campaign.isMedia ? `/studio/campaigns?view=library&campaign=${campaign.id}` : `/studio/campaigns/${campaign.id}`} key={campaign.id}>{content}</Link>;
              })}
            </div>
          ) : <div className="empty-campaign"><div className="empty-signal" aria-hidden="true"><i /><i /><i /></div><p>{canCreate ? "Write an announcement in every language your campus reads, then approve it for the right campus screens." : "No campaigns are available to view yet."}</p>{canCreate ? <Link href="/studio/campaigns/new">Prepare an announcement <AppIcon icon={ArrowRight01Icon} size={14} /></Link> : null}</div>}
        </div>

        <div className="panel" id="screens">
          <div className="panel-heading"><div><h2>Campus displays</h2></div><span>{onlineCount} of {screens.length} online</span></div>
          <div className="screen-list">
            {screens.map((screen) => (
              <Link className="screen-row" href={screen.phoneSlug ? `/s/${screen.phoneSlug}` : `/player/${screen.id}`} key={screen.id}>
                <span className={`status-dot status-dot--${screen.status}`} aria-label={screen.status} />
                <div><strong>{screen.name}</strong><small>{screen.campus} · {screen.location}{screen.status === "online" ? "" : ` · ${screenStatusLabel(screen.status)}`}</small></div>
                <span className="screen-tag">{screen.tags[0]}</span><AppIcon icon={ArrowUpRight01Icon} size={14} />
              </Link>
            ))}
          </div>
        </div>
      </section>
    </StudioShell>
  );
}
