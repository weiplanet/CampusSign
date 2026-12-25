import "server-only";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { cookies } from "next/headers";
import { cache } from "react";
import { parseCampaignContent, parseCampaignFields } from "./campaign-content";
import { demoAssetIds, demoScreenIds, demoWorkspace, type DemoCampaign, type DemoChanges } from "./demo-data";
import { parseNoticeTemplate, type NoticeTemplate } from "./notice-templates";

export const demoCookie = "campussign-demo-v1";
const maxDecoded = 32768;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

// Cookies hold only edits, never credentials. Treat the entire payload as untrusted.
function validateCampaign(campaign: DemoCampaign): DemoCampaign {
  const { id, content, screenIds, status, assetId, createdAt } = campaign;
  if (typeof id !== "string" || !uuid.test(id) || !Array.isArray(screenIds)
    || !screenIds.every((s) => demoScreenIds.includes(s)) || new Set(screenIds).size !== screenIds.length
    || !["published", "draft"].includes(status) || typeof createdAt !== "string" || !Number.isFinite(Date.parse(createdAt))
    || (status === "published" && (!screenIds.length || !content.startsAt || !content.endsAt))) throw new Error("Invalid demo campaign");
  new Intl.DateTimeFormat("en", { timeZone: content.timezone });
  if (assetId !== undefined) {
    if (!demoAssetIds.includes(assetId)) throw new Error("Invalid demo media");
    return { id, status, screenIds, assetId, createdAt, content: { ...parseCampaignFields(content, 3600), copyBlocks: [] } };
  }
  return { id, status, screenIds, createdAt, content: parseCampaignContent(content) };
}

export const getDemo = cache(async () => {
  const value = (await cookies()).get(demoCookie)?.value;
  if (!value) return demoWorkspace();
  try {
    const json = inflateRawSync(Buffer.from(value, "base64url"), { maxOutputLength: maxDecoded });
    // Older cookies have no deleted list or templates.
    const { edits, orders, deleted = [], templates = [] } = JSON.parse(json.toString()) as DemoChanges;
    if (edits.length > 30 || new Set(edits.map((c) => c.id)).size !== edits.length
      || !Array.isArray(deleted) || !deleted.every((id) => typeof id === "string" && uuid.test(id))
      || !Array.isArray(templates) || templates.length > 30 || !templates.every((t) => typeof t.id === "string" && uuid.test(t.id))) return demoWorkspace();
    for (const [screen, ids] of Object.entries(orders)) {
      if (!demoScreenIds.includes(screen) || !Array.isArray(ids) || !ids.every((id) => typeof id === "string" && uuid.test(id))) return demoWorkspace();
    }
    return demoWorkspace({ edits: edits.map(validateCampaign), orders, deleted, templates: templates.map((t) => ({ ...parseNoticeTemplate(t), id: t.id })) });
  } catch {
    return demoWorkspace();
  }
});

async function save(changes: DemoChanges, result: object) {
  const json = JSON.stringify(changes);
  const value = deflateRawSync(json).toString("base64url");
  if (changes.edits.length > 30 || Buffer.byteLength(json) > maxDecoded || value.length > 3800) {
    return Response.json({ error: "Demo storage is full. Reset the demo to start again." }, { status: 409 });
  }
  (await cookies()).set(demoCookie, value, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 3600 });
  return Response.json(result);
}

export async function saveDemoCampaign(input: Pick<DemoCampaign, "content" | "status" | "assetId"> & { id?: string; screenIds: unknown }) {
  const { campaigns, changes } = await getDemo();
  const previous = campaigns.find((c) => c.id === input.id);
  if (input.id !== undefined && (!previous || previous.assetId !== input.assetId || (previous.status === "published" && input.status === "draft"))) {
    return Response.json({ error: "Campaign unavailable. Refresh the demo and try again." }, { status: 409 });
  }
  const id = input.id ?? crypto.randomUUID();
  try {
    const next = validateCampaign({ ...input, id, screenIds: input.screenIds as string[], createdAt: previous?.createdAt ?? new Date().toISOString() });
    const edits = [next, ...changes.edits.filter((c) => c.id !== id)];
    return save({ ...changes, edits }, { campaignId: id, status: next.status });
  } catch {
    return Response.json({ error: "Review the campaign fields, schedule and target screens." }, { status: 400 });
  }
}

export async function takeDownDemoCampaign(id: string) {
  const { campaigns, changes } = await getDemo();
  const campaign = campaigns.find((c) => c.id === id);
  if (campaign?.status !== "published") return Response.json({ error: "This campaign is no longer published. Refresh and try again." }, { status: 409 });
  const edits = [{ ...campaign, status: "draft" as const }, ...changes.edits.filter((c) => c.id !== id)];
  return save({ ...changes, edits }, { campaignId: id, status: "draft" });
}

export async function deleteDemoCampaign(id: string) {
  const { campaigns, changes } = await getDemo();
  if (!campaigns.some((c) => c.id === id)) return Response.json({ error: "This campaign no longer exists." }, { status: 404 });
  const edits = changes.edits.filter((c) => c.id !== id);
  // Sample campaigns come back unless they are remembered as deleted.
  const isSample = demoWorkspace().campaigns.some((c) => c.id === id);
  return save({ ...changes, edits, deleted: isSample ? [...changes.deleted, id] : changes.deleted }, { campaignId: id });
}

/** Returns null when the name is taken. */
export async function saveDemoTemplate(template: Omit<NoticeTemplate, "id">) {
  const { templates, changes } = await getDemo();
  if (templates.some((t) => t.name === template.name)) return null;
  const id = crypto.randomUUID();
  return save({ ...changes, templates: [{ ...template, id }, ...(changes.templates ?? [])] }, { templateId: id });
}

export async function deleteDemoTemplate(id: string) {
  const { templates, changes } = await getDemo();
  if (!templates.some((t) => t.id === id)) return Response.json({ error: "This template no longer exists." }, { status: 404 });
  const added = changes.templates ?? [];
  // Sample templates come back unless they are remembered as deleted.
  const isSample = !added.some((t) => t.id === id);
  return save({ ...changes, templates: added.filter((t) => t.id !== id), deleted: isSample ? [...changes.deleted, id] : changes.deleted }, { templateId: id });
}

export async function reorderDemo(screenId: string, itemIds: unknown) {
  const { playlist, changes } = await getDemo();
  const current = playlist(screenId).map((c) => c.id);
  if (!demoScreenIds.includes(screenId) || !Array.isArray(itemIds) || current.length !== itemIds.length || !current.every((id) => itemIds.includes(id))) {
    return Response.json({ error: "The playlist changed. Refresh and try again." }, { status: 409 });
  }
  return save({ ...changes, orders: { ...changes.orders, [screenId]: itemIds } }, { itemIds });
}
