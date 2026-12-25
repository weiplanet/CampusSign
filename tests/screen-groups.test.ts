import assert from "node:assert/strict";
import test from "node:test";
import { screenGroups, toggleScreenGroup } from "../src/lib/screen-groups.ts";

const screens = [
  { id: "a", campus: "Maple Grove", tags: ["Students", "Public"], phoneSlug: null },
  { id: "b", campus: "Cedar Heights", tags: ["students"], phoneSlug: null },
  { id: "c", campus: "maple grove", tags: ["Students", "students"], phoneSlug: null },
  { id: "p1", campus: "Maple Grove", tags: ["Phones"], phoneSlug: "maple" },
  { id: "p2", campus: "Cedar Heights", tags: ["Phones", "Students"], phoneSlug: "cedar" },
];

test("screens group by campus and tag, ignoring capitals and groups of one", () => {
  assert.deepEqual(screenGroups(screens), [
    { label: "All TVs", screenIds: ["a", "b", "c"] },
    { label: "Maple Grove", screenIds: ["a", "c"] },
    { label: "Students", screenIds: ["a", "b", "c"] },
    { label: "Student phones", screenIds: ["p1", "p2"] },
  ]);
  assert.deepEqual(screenGroups(screens.slice(0, 1)), []);
});

test("a public phone page is never chosen along with TVs", () => {
  for (const { label, screenIds } of screenGroups(screens)) {
    assert.equal(screenIds.some((id) => id.startsWith("p")), label === "Student phones", label);
  }
});

test("choosing a group keeps other screens, and choosing it again removes only the group", () => {
  const maple = { label: "Maple Grove", screenIds: ["a", "c"] };
  assert.deepEqual(toggleScreenGroup(["p1", "a"], maple), ["p1", "a", "c"]);
  assert.deepEqual(toggleScreenGroup(["p1", "a", "c"], maple), ["p1"]);
});
