import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { AddScreenDialog } from "@/components/add-screen-dialog";
import { EditScreenDialog } from "@/components/edit-screen-dialog";
import { StudioShell } from "@/components/studio-shell";
import { getStudioScreenRotations, type ScreenRotation } from "@/lib/screen-rotation";
import { formatLastSeen, screenStatusLabel } from "@/lib/screen-status";
import { getStudioScreens } from "@/lib/studio-data";
import { getWorkspace } from "@/lib/workspace";
import { buildWall, networkSummary } from "@/lib/screen-wall";

export const metadata: Metadata = { title: "Screens" };
export const dynamic = "force-dynamic";

/** Phones list every live notice, while a TV plays only the most urgent ones. */
function noticeCount(rotation?: ScreenRotation) {
  const count = rotation?.items.filter((item) => item.state === "live").length ?? 0;
  return `${count} notice${count === 1 ? "" : "s"}`;
}

export default async function ScreensPage() {
  const access = await getWorkspace();
  const { tenantId, settings } = access;
  const [{ screens, error: screensError }, { rotations, error: rotationsError }] = await Promise.all([
    getStudioScreens(tenantId),
    getStudioScreenRotations(tenantId),
  ]);
  const error = screensError ?? rotationsError;
  const readOnly = access.configured && access.role === "viewer";
  const canUpdate = access.configured && access.canManage;
  const entries = buildWall(screens, rotations);

  return (
    <StudioShell active="screens" readOnly={readOnly} canManageUsers={access.role === "owner" || access.role === "admin"}>
      <header className="page-header management-header">
        <div>
          <h1>Screens</h1>
          {error ? null : networkSummary(entries).map((sentence) => <p key={sentence}>{sentence}</p>)}
        </div>
        {readOnly ? null : <AddScreenDialog tenantId={tenantId} configured={access.configured} canCreate={access.canManage} workspaceTimezone={settings.timezone} />}
      </header>

      {error ? (
        <div className="campaign-load-error" role="alert"><strong>Screens unavailable</strong><p>{error}</p></div>
      ) : entries.length === 0 ? (
        <div className="campaign-load-error"><strong>No screens yet</strong><p>Add a display to pair a player with it and start sending campus notices to the wall.</p></div>
      ) : (
        <section className="screen-wall" aria-label="Campus displays">
          {entries.map(({ screen, rotation, playing, unseen }) => (
            <article className={`wall-screen${unseen ? " wall-screen--unseen" : ""}`} key={screen.id}>
              <div className={`wall-frame wall-frame--${screen.orientation}${playing ? " wall-frame--playing" : ""}${screen.status === "online" ? "" : " wall-frame--dark"}`}>
                {playing ? <p className="wall-frame-title">{rotation?.nowPlaying}</p> : <p className="wall-frame-standby">Standing by</p>}
              </div>
              <div className="wall-body">
                <h2>{screen.name}</h2>
                <p className="wall-place">{screen.campus} · {screen.location}{screen.phoneSlug ? "" : screen.orientation === "portrait" ? " · Portrait" : " · Landscape"}</p>
                <p className="wall-status">
                  <span className={`status-dot status-dot--${screen.status}`} aria-hidden="true" />
                  <strong>{screenStatusLabel(screen.status)}</strong>{formatLastSeen(screen.lastSeenAt) ? ` · ${formatLastSeen(screen.lastSeenAt)}` : ""}
                </p>
                {unseen ? <p className="wall-warning" role="status">Live here, but {screen.status === "unpaired" ? "no player has ever connected to this screen" : "the screen has gone dark"}, so nobody is reading it.</p> : null}
                <p className="wall-playing">
                  {playing && screen.phoneSlug
                    ? `${noticeCount(rotation)} on the phone page`
                    : playing
                    ? `${rotation?.slideCount} slide${rotation?.slideCount === 1 ? "" : "s"} in a ${rotation?.durationSeconds} second loop`
                    : rotation?.items.length
                      ? `${rotation.items.length} scheduled item${rotation.items.length === 1 ? "" : "s"}, none of them active now`
                      : "No content has been assigned to this screen"}
                </p>
              </div>
              <div className="wall-actions">
                <Link className="button button--secondary" href={`/studio/screens/${screen.id}`}>{readOnly ? "View rotation" : screen.phoneSlug ? "Manage notices" : "Manage rotation"}</Link>
                {screen.phoneSlug ? <Link className="button button--secondary" href={`/studio/screens/${screen.id}#share`}>Link and QR code</Link> : canUpdate && <Link className="button button--secondary" href={`/studio/screens/${screen.id}#device`}>Manage device</Link>}
                <Link className="button button--quiet" href={screen.phoneSlug ? `/s/${screen.phoneSlug}` : `/player/${screen.id}`} target="_blank">{screen.phoneSlug ? "Open phone page" : "Preview screen"} <AppIcon icon={ArrowUpRight01Icon} size={15} /></Link>
                {canUpdate ? <EditScreenDialog screen={screen} tenantId={tenantId} workspaceTimezone={settings.timezone} /> : null}
              </div>
            </article>
          ))}
        </section>
      )}
    </StudioShell>
  );
}
