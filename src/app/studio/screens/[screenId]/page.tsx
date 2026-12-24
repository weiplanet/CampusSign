import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ArrowLeft01Icon, ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { rotationKindLabel } from "@/lib/campaign-display";
import { PhonePageShare } from "@/components/phone-page-share";
import { RemoveDialog } from "@/components/remove-dialog";
import { RotationItemList } from "@/components/rotation-item-list";
import { StudioShell } from "@/components/studio-shell";
import { ScreenDevice } from "@/components/screen-device";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { qrCodeDataUrl } from "@/lib/qr-code";
import { getStudioScreenRotation } from "@/lib/screen-rotation";
import { formatLastSeen, screenStatusLabel } from "@/lib/screen-status";
import { getWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Screen rotation" };
export const dynamic = "force-dynamic";

export default async function ScreenRotationPage({ params }: { params: Promise<{ screenId: string }> }) {
  const { screenId } = await params;
  const access = await getWorkspace();
  const { tenantId, settings } = access;
  const { screen, rotation, error } = await getStudioScreenRotation(tenantId, screenId);
  if (!screen && !error) notFound();
  const readOnly = access.configured && access.role === "viewer";
  const canReorder = access.role === "owner" || access.role === "admin" || access.role === "editor";
  // Everything on this page is answering "when does this appear here", so times
  // are stated in the screen's own zone, falling back to the workspace zone.
  const timezone = screen?.timezone ?? settings.timezone;
  const client = screen && !screen.phoneSlug && access.configured && access.canManage ? await createSupabaseServerClient() : null;
  const device = client ? await client.from("screen_devices").select("id,paired_at")
    .eq("screen_id", screenId).gt("expires_at", new Date().toISOString()).maybeSingle() : null;
  const phoneSlug = screen?.phoneSlug ?? null;
  // The demo runs without a configured site address, so use the one being visited.
  const request = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || `${request.get("x-forwarded-proto") ?? "http"}://${request.get("host")}`;
  const phoneUrl = `${origin}/s/${phoneSlug}`;

  return (
    <StudioShell active="screens" readOnly={readOnly} canManageUsers={access.role === "owner" || access.role === "admin"}>
      <header className="rotation-page-header">
        <div><Link className="back-link" href="/studio/screens"><AppIcon icon={ArrowLeft01Icon} size={14} />Screens</Link><h1>{screen?.name ?? "Screen unavailable"}</h1><p>{screen ? `${screen.campus} · ${screen.location}${phoneSlug ? "" : screen.orientation === "portrait" ? " · Portrait" : " · Landscape"}` : error}</p>{screen ? <p className="screen-heartbeat"><strong>{screenStatusLabel(screen.status)}</strong>{formatLastSeen(screen.lastSeenAt) ? ` · ${formatLastSeen(screen.lastSeenAt)}` : ""}</p> : null}</div>
        {screen ? <div className="rotation-header-actions">{access.configured && access.canManage ? <RemoveDialog label="Remove screen" className="button button--secondary" title={`Remove ${screen.name}?`} description={`${phoneSlug ? "Its link and QR code stop working" : "Its display is disconnected"} and its running order is deleted. This cannot be undone. Campaigns stay in Studio, but any that only play here will no longer show anywhere.`} url="/api/screens" body={{ tenantId, screenId: screen.id }} redirectTo="/studio/screens" /> : null}{readOnly ? null : <Link className="button button--secondary" href="/studio/campaigns/new">Add announcement</Link>}<Link className="button button--primary" href={phoneSlug ? `/s/${phoneSlug}` : `/player/${screen.id}`} target="_blank">{phoneSlug ? "Open phone page" : "Preview screen"} <AppIcon icon={ArrowUpRight01Icon} size={15} /></Link></div> : null}
      </header>

      {screen && phoneSlug ? <PhonePageShare url={phoneUrl} qr={qrCodeDataUrl(phoneUrl)} slug={phoneSlug} school={screen.campus} /> : null}
      {device && (device.error || (!process.env.SUPABASE_SERVICE_ROLE_KEY && !device.data) ?
        <p className="notice notice--demo" role="alert">To enable pairing, apply the screen pairing migration and configure the server’s Supabase service role key.</p> :
        <ScreenDevice key={device.data?.id ?? screenId} screenId={screenId} deviceId={device.data?.id} pairedAt={device.data?.paired_at} />)}

      {error ? <div className="campaign-load-error" role="alert"><strong>Rotation unavailable</strong><p>{error}</p></div> : rotation ? <>
        {phoneSlug ? null : <><section className="rotation-overview" aria-label="Current screen rotation">
          <div><small>Active items</small><strong>{rotation.activeItems.length}</strong></div>
          <div><small>Slides per loop</small><strong>{rotation.slideCount}</strong></div>
          <div><small>Loop duration</small><strong>{rotation.durationSeconds}<em>sec</em></strong></div>
          <div><small>Playing first</small><strong className="rotation-now-playing">{rotation.nowPlaying ?? "Standing by"}</strong></div>
        </section>

        <section className="broadcast-reel-panel">
          <div className="panel-heading"><div><h2>What viewers see, in order</h2></div><span>{rotation.slideCount ? `${rotation.durationSeconds} second loop` : "No active content"}</span></div>
          {rotation.activeItems.length ? <ol className="broadcast-reel">{rotation.activeItems.map((item) => <li className={`broadcast-reel-item broadcast-reel-item--${item.kind}`} key={item.id} style={{ flexGrow: Math.max(item.durationSeconds, 1) }}><div><strong>{item.title}</strong><small>{item.kind === "text" ? item.languages.join(" · ") : rotationKindLabel(item.kind)} · {item.slideCount} slide{item.slideCount === 1 ? "" : "s"} · {item.durationSeconds}s</small></div></li>)}</ol> : <div className="rotation-empty"><strong>This screen is standing by.</strong><p>Publish an announcement or schedule media for this screen to start its rotation.</p></div>}
        </section></>}

        <section className="rotation-items-panel">
          <div className="panel-heading"><div><h2>Schedule and sequence</h2><p className="panel-note">Times shown in {timezone}{screen?.timezone ? "" : ", the workspace timezone"}</p></div><span>{rotation.items.length} item{rotation.items.length === 1 ? "" : "s"}</span></div>
          {rotation.items.length ? <RotationItemList playlistId={rotation.id} initialItems={rotation.items} canReorder={canReorder} readOnly={readOnly} timezone={timezone} /> : <div className="rotation-empty"><strong>No content has been assigned.</strong><p>Target this screen when publishing an announcement or scheduling media.</p></div>}
        </section>
      </> : <div className="campaign-load-error"><strong>This screen has no rotation yet</strong><p>Publish an announcement or schedule media to this screen to start its rotation.</p></div>}
    </StudioShell>
  );
}
