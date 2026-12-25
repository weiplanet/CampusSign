"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown01Icon, ArrowRight01Icon, ArrowUp01Icon, FileImageIcon, FilePlayIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { formatRepeat, rotationKindLabel, rotationStateLabel } from "@/lib/campaign-display";
import type { ScreenRotationItem } from "@/lib/screen-rotation";

function formatWindow(value: string | null, timezone: string) {
  if (!value) return "No boundary";
  try {
    return new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(new Date(value));
  } catch {
    return new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(value));
  }
}

export function RotationItemList({ playlistId, initialItems, canReorder, readOnly, timezone }: { playlistId: string; initialItems: ScreenRotationItem[]; canReorder: boolean; readOnly: boolean; timezone: string }) {
  const [items, setItems] = useState(initialItems);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function moveItem(index: number, offset: -1 | 1) {
    const nextIndex = index + offset;
    if (saving || nextIndex < 0 || nextIndex >= items.length) return;

    const previousItems = items;
    const nextItems = [...items];
    [nextItems[index], nextItems[nextIndex]] = [nextItems[nextIndex], nextItems[index]];
    setItems(nextItems);
    setSaving(true);
    setError("");

    try {
      const response = await fetch(`/api/playlists/${playlistId}/order`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemIds: nextItems.map((item) => item.id) }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Campaign order could not be saved.");
      router.refresh();
    } catch (requestError) {
      setItems(previousItems);
      setError(requestError instanceof Error ? requestError.message : "Campaign order could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return <>
    <ol className="rotation-item-list">
      {items.map((item, index) => <li className="rotation-item-row" key={item.id}>
        <span className="rotation-position">{index + 1}</span>
        <div className={`rotation-kind rotation-kind--${item.kind}`}>{item.kind === "video" ? <AppIcon icon={FilePlayIcon} size={18} /> : item.kind === "image" ? <AppIcon icon={FileImageIcon} size={18} /> : item.kind === "document" ? "PDF" : "Aa"}</div>
        <div className="rotation-item-copy"><div><strong>{item.title}</strong><span className={`campaign-state campaign-state--${item.state === "live" ? "live" : item.state === "scheduled" ? "scheduled" : "expired"}`}>{rotationStateLabel(item.state)}</span></div><p>{item.urgency === "standby" ? "Standby · " : ""}{item.kind === "text" ? item.languages.join(" · ") : rotationKindLabel(item.kind)} · {item.slideCount} slide{item.slideCount === 1 ? "" : "s"} · {item.durationSeconds} seconds</p><small>{item.repeat ? `${formatRepeat(item.repeat)}${item.timezone === timezone ? "" : ` (${item.timezone})`} · ` : ""}{formatWindow(item.startsAt, timezone)} → {formatWindow(item.endsAt, timezone)}</small></div>
        <div className="rotation-item-actions">
          {canReorder ? <div className="rotation-order-controls" aria-label={`Change order of ${item.title}`}>
            <button type="button" disabled={saving || index === 0} onClick={() => moveItem(index, -1)} aria-label={`Move ${item.title} up`} title="Move up"><AppIcon icon={ArrowUp01Icon} size={15} /></button>
            <button type="button" disabled={saving || index === items.length - 1} onClick={() => moveItem(index, 1)} aria-label={`Move ${item.title} down`} title="Move down"><AppIcon icon={ArrowDown01Icon} size={15} /></button>
          </div> : null}
          <Link href={item.kind === "text" ? `/studio/campaigns/${item.campaignId}` : "/studio/campaigns?view=library"}>{readOnly ? "View" : "Edit"} <AppIcon icon={ArrowRight01Icon} size={13} /></Link>
        </div>
      </li>)}
    </ol>
    <p className="rotation-order-status" role="status" aria-live="polite">{error || (saving ? "Saving campaign order…" : "")}</p>
  </>;
}
