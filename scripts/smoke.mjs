import assert from "node:assert/strict";

const baseUrl = (process.env.SMOKE_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const seededScreenId = "11111111-1111-4111-8111-111111111111";

const health = await fetch(`${baseUrl}/api/health`);
assert.equal(health.status, 200, "Configuration incomplete. Run npm run doctor.");
assert.deepEqual(await health.json(), { ok: true, mode: "connected" });

const signIn = await fetch(`${baseUrl}/sign-in`, { redirect: "manual" });
assert.equal(signIn.status, 200, `Expected /sign-in to return 200, received ${signIn.status}.`);
assert.match(signIn.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
assert.equal(signIn.headers.get("referrer-policy"), "no-referrer");
assert.match(await signIn.text(), /Welcome back/, "The sign-in form did not render.");

const studio = await fetch(`${baseUrl}/studio`, { redirect: "manual" });
assert.ok([200, 307, 308].includes(studio.status), `Expected /studio to render or redirect, received ${studio.status}.`);
if (studio.status !== 200) assert.match(studio.headers.get("location") ?? "", /\/sign-in$/, "Unauthenticated Studio did not redirect to sign-in.");

const player = await fetch(`${baseUrl}/api/player/${seededScreenId}/active`);
assert.equal(player.status, 401, "An unpaired visitor must not receive the screen playlist.");
const media = await fetch(`${baseUrl}/api/player/${seededScreenId}/media`);
assert.equal(media.status, 401, "An unpaired visitor must not access player media.");

const phonePage = await fetch(`${baseUrl}/s/no-such-school`);
assert.equal(phonePage.status, 404, "An unknown phone page link must not load.");

console.log(`Smoke check passed for ${baseUrl}`);
