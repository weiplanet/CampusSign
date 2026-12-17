"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { demoSettingsCookie, getWorkspace, memberships, workspaceCookie } from "@/lib/workspace";
import { validateSettings, type WorkspaceSettings } from "@/lib/workspace-settings";

export async function selectWorkspace(form: FormData) {
  const tenantId = form.get("tenantId");
  const result = await memberships();
  if (typeof tenantId !== "string" || !result?.rows.some((row) => row.tenant_id === tenantId)) {
    redirect("/studio/workspaces");
  }
  (await cookies()).set(workspaceCookie, tenantId, { httpOnly: true, sameSite: "lax", path: "/" });
  revalidatePath("/studio", "layout");
  redirect("/studio");
}

export async function updateWorkspace(tenantId: string, input: WorkspaceSettings) {
  const active = await getWorkspace();
  if (!active.canManage || tenantId !== active.tenantId) return "Workspace or access changed. Refresh before saving.";
  const invalid = validateSettings(input);
  if (invalid) return invalid;
  const { timezone, defaultLanguageCode, logo } = input;
  const name = input.name.trim();
  const client = await createSupabaseServerClient();
  if (!client) {
    const value = Buffer.from(JSON.stringify({ name, timezone, defaultLanguageCode, logo })).toString("base64url");
    if (value.length > 3800) return "This logo is too large for the temporary demo. Try a simpler image.";
    (await cookies()).set(demoSettingsCookie, value, { maxAge: 3600, httpOnly: true, sameSite: "lax", path: "/" });
  } else {
    const { data, error } = await client.from("tenants")
      .update({ name, timezone, default_language_code: defaultLanguageCode, logo })
      .eq("id", active.tenantId).select("id").maybeSingle();
    if (error?.code === "PGRST204") return "Apply the workspace settings migration in Supabase before saving.";
    if (error || !data) return "Settings could not be saved. Check your access and timezone, then try again.";
  }
  revalidatePath("/studio", "layout");
  return null;
}
