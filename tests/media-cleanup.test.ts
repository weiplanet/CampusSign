import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { deleteUnusedMedia, removeMediaObjects } from "../src/lib/media-cleanup.ts";

function clientFor(fetch: typeof globalThis.fetch) {
  return createClient("https://example.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch },
  });
}

const document = { id: "doc", campaignCount: 0, pagePaths: ["school/page.png"] };

test("a concurrent campaign reference aborts deletion before storage cleanup", async () => {
  const calls: string[] = [];
  const client = clientFor(async (url, init) => {
    calls.push(`${init?.method} ${new URL(String(url)).pathname}`);
    return Response.json({ code: "23503", message: "foreign key violation" }, { status: 409 });
  });
  await assert.rejects(deleteUnusedMedia(client, "school", [document]), /now in use/);
  assert.deepEqual(calls, ["DELETE /rest/v1/media_assets"]);
});

test("only deleted records contribute storage paths, including PDF pages", async () => {
  const client = clientFor(async (url) => {
    assert.equal(new URL(String(url)).searchParams.get("tenant_id"), "eq.school");
    return Response.json([{ id: "doc", storage_path: "school/source.pdf" }]);
  });
  const result = await deleteUnusedMedia(client, "school", [
    document, { id: "missing", campaignCount: 0, pagePaths: ["school/other.png"] },
  ]);
  assert.deepEqual(result, { count: 1, paths: ["school/source.pdf", "school/page.png"] });
});

test("storage retry keeps unconfirmed paths and never sends another tenant's paths", async () => {
  let request;
  const client = clientFor(async (_, init) => {
    request = JSON.parse(String(init?.body));
    return Response.json([{ name: "school/source.pdf" }]);
  });
  const pending = await removeMediaObjects(client, "school", ["school/source.pdf", "school/page.png", "other/x"]);
  assert.deepEqual(request, { prefixes: ["school/source.pdf", "school/page.png"] });
  assert.deepEqual(pending, ["school/page.png", "other/x"]);
});
