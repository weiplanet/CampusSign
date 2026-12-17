import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AppRole } from "@/lib/studio-data";
import { supportedLanguages } from "@/lib/campaign-content";
import { validateSettings, validLogo, validTimeZone, type WorkspaceSettings } from "@/lib/workspace-settings";

export const workspaceCookie = "campussign-workspace";
export const demoSettingsCookie = "campussign-demo-settings";

type Membership = {
  tenant_id: string;
  role: AppRole;
  tenants: { name: string; timezone: string; default_language_code: WorkspaceSettings["defaultLanguageCode"]; logo?: string | null };
};

export const memberships = cache(async () => {
  const client = await createSupabaseServerClient();
  if (!client) return null;
  const { data: auth } = await client.auth.getUser();
  if (!auth.user) redirect("/sign-in");
  // RLS also allows reading teammates, so filter to this user's memberships.
  const { data, error } = await client.from("tenant_memberships")
    .select("tenant_id,role,tenants!inner(*)").eq("user_id", auth.user.id).order("created_at");
  return { rows: (data ?? []) as unknown as Membership[], error: Boolean(error) };
});

async function demoSettings(): Promise<WorkspaceSettings> {
  const value = (await cookies()).get(demoSettingsCookie)?.value;
  if (value) {
    try {
      const parsed = JSON.parse(Buffer.from(value, "base64url").toString());
      if (!validateSettings(parsed)) return parsed;
    } catch {
      // A stale or malformed demo cookie should never block the demo.
    }
  }
  return { name: "Wei Education", timezone: "America/Vancouver", defaultLanguageCode: "en", logo: null };
}

export const getWorkspace = cache(async () => {
  const result = await memberships();
  if (!result) {
    return {
      tenantId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", configured: false, role: "owner" as AppRole,
      canManage: true, canSwitch: false, settings: await demoSettings(),
    };
  }
  const selection = (await cookies()).get(workspaceCookie)?.value;
  const row = result.rows.length === 1 ? result.rows[0] : result.rows.find((entry) => entry.tenant_id === selection);
  if (!row || result.error) redirect("/studio/workspaces");
  const { name, timezone, default_language_code, logo } = row.tenants;
  const settings: WorkspaceSettings = {
    name,
    timezone: validTimeZone(timezone) ? timezone : "UTC",
    defaultLanguageCode: Object.hasOwn(supportedLanguages, default_language_code) ? default_language_code : "en",
    logo: validLogo(logo) ? logo : null,
  };
  return {
    tenantId: row.tenant_id, configured: true, role: row.role, settings,
    canManage: row.role === "owner" || row.role === "admin", canSwitch: result.rows.length > 1,
  };
});
