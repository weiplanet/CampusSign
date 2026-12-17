import assert from "node:assert/strict";
import test from "node:test";
import { validateSettings, workspaceInitials, type WorkspaceSettings } from "../src/lib/workspace-settings.ts";

const school: WorkspaceSettings = { name: "Cedar Heights", defaultLanguageCode: "fr", timezone: "Europe/Paris", logo: null };

test("workspace defaults accept regional zones and the supported language variants", () => {
  assert.equal(validateSettings(school), null);
  assert.equal(validateSettings({ ...school, timezone: "UTC", defaultLanguageCode: "zh-Hant" }), null);
  assert.equal(workspaceInitials("  École   du Lac "), "ÉD");
});

test("invalid settings cannot be submitted through a direct action or demo cookie", () => {
  for (const update of [
    { name: "  x  " }, { name: "a".repeat(121) }, { timezone: "Invalid/Zone" },
    { defaultLanguageCode: "constructor" }, { logo: "https://example.org/tracker" },
    { logo: "data:image/svg+xml;base64,PHN2Zz4=" }, { logo: "data:image/webp;base64,UklGR" + "a".repeat(32768) },
  ]) {
    assert.ok(validateSettings({ ...school, ...update } as WorkspaceSettings));
  }
});
