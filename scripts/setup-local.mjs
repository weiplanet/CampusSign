import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

async function setup() {
  if (existsSync(".env.local") || existsSync(".env") || process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase environment or environment file already present. Use a clean checkout, or npm run local:start to restart an existing local stack.");
  }
  console.log("Starting local Supabase with Docker. The first run downloads the service images.");
  execSync("npm run local:start", { stdio: ["ignore", "ignore", "inherit"] });
  const status = JSON.parse(execSync("npx --yes supabase@2.122.1 status -o json", {
    encoding: "utf8", stdio: ["ignore", "pipe", "inherit"],
  }));
  const { API_URL: url, ANON_KEY: publicKey, SERVICE_ROLE_KEY: serverKey } = status;
  if (url !== "http://127.0.0.1:54321" || !publicKey || !serverKey) {
    throw new Error("Expected local Supabase at http://127.0.0.1:54321 with both API keys. Check the CLI and supabase/config.toml.");
  }
  const admin = createClient(url, serverKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin.from("tenant_memberships").select("user_id").eq("tenant_id", tenant).eq("role", "owner").limit(1);
  if (error) throw new Error("Cannot read local memberships. Check that the local migrations ran.");
  if (!data.length) {
    const email = "owner@campussign.test";
    const password = randomBytes(18).toString("base64url");
    const { data: actor, error: createError } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (createError) throw new Error("Could not create the local owner. Check Auth users in local Supabase Studio.");
    const { error: grantError } = await admin.from("tenant_memberships").insert({ tenant_id: tenant, user_id: actor.user.id, role: "owner" });
    if (grantError) {
      await admin.auth.admin.deleteUser(actor.user.id);
      throw new Error("Could not add the local owner. Check that supabase/seed.sql ran.");
    }
    console.log(`Local sign-in (save this password now):\nEmail: ${email}\nPassword: ${password}`);
  } else {
    console.log("Local owner already exists. Use the existing credentials.");
  }
  writeFileSync(".env.local", [
    `NEXT_PUBLIC_SUPABASE_URL=${url}`,
    `NEXT_PUBLIC_SUPABASE_ANON_KEY=${publicKey}`,
    `SUPABASE_SERVICE_ROLE_KEY=${serverKey}`,
    "NEXT_PUBLIC_SITE_URL=http://localhost:3000",
    "",
  ].join("\n"), { flag: "wx", mode: 0o600 });
  console.log("Created .env.local. Run npm run doctor, then npm run dev and open http://localhost:3000/sign-in.");
}

setup().catch((error) => {
  console.error(error.status !== undefined ? "Local Supabase CLI failed. Check Docker and the CLI output above." : error.message);
  process.exitCode = 1;
});
