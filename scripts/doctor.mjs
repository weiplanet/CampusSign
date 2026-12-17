import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checkDeployment } from "../src/lib/config-health.ts";

const build = process.argv.includes("--build");
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}
const config = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  publicKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  site: process.env.NEXT_PUBLIC_SITE_URL,
  serverKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
};
const { demo, errors } = checkDeployment(config, build);

async function probe(name, check, hint) {
  try {
    if (await check()) {
      console.log(`OK: ${name}`);
      return;
    }
  } catch {
    // Never print underlying request details or credentials.
  }
  errors.push(`${name}: ${hint}`);
}

if (!errors.length && !demo && !build) {
  const options = {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (url, init) => fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(10000) }) },
  };
  const admin = createClient(config.url, config.serverKey, options);
  await probe("Supabase Auth", async () => {
    const response = await options.global.fetch(new URL("/auth/v1/settings", config.url), { headers: { apikey: config.publicKey } });
    return response.ok && Boolean((await response.json()).external);
  }, "check the project URL, public key and network.");
  await probe("Workspace schema", async () => !(await admin.from("tenants").select("id,logo").limit(0)).error,
    "check the server key and workspace settings migration.");
  await probe("Display pairing", async () => !(await admin.rpc("device_status", { device_hash: "0".repeat(64) })).error,
    "check the screen pairing migration.");
  await probe("Private media bucket", async () => {
    const { data } = await admin.storage.getBucket("campaign-media");
    return data?.public === false && Number(data.file_size_limit) >= 250 * 1024 * 1024;
  }, "check the private campaign-media bucket and its 250 MB limit.");
  await probe("Workspace owner", async () => {
    const { data } = await admin.from("tenant_memberships").select("tenant_id").eq("role", "owner").limit(1);
    return data?.length === 1;
  }, "create your first owner using docs/installation.md.");
}

if (errors.length) {
  for (const error of errors) console.error(`FAIL: ${error}`);
  process.exitCode = 1;
} else {
  console.log(demo ? "Demo mode: no Supabase project configured." : build ? "Public build configuration checked." : "Connected workspace checks passed.");
}
