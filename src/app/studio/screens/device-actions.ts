"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/lib/workspace";

export async function manageDevice(screenId: string, input: { code: string } | { disconnectId: string }) {
  const client = await createSupabaseServerClient();
  const access = await getWorkspace();
  if (!client || !access.canManage) return "Only owners and admins can manage devices.";
  const { data: screen } = await client.from("screens").select("id").eq("id", screenId)
    .eq("tenant_id", access.tenantId).maybeSingle();
  if (!screen) return "This screen is not in your current workspace.";
  const code = "code" in input ? input.code.replace(/\s/g, "") : null;
  if (code !== null && !/^\d{6}$/.test(code)) return "Enter the six digits shown on the display.";
  const { data, error } = await client.rpc("manage_screen_device", {
    target_screen_id: screenId, code, disconnect_id: "disconnectId" in input ? input.disconnectId : null,
  });
  if (error) return "Device management is unavailable. Check the pairing migration.";
  if (data === "invalid") return "That code is incorrect, expired or already used.";
  if (data === "limited") return "Too many attempts. Try again in five minutes.";
  if (data !== "ok") return "The device or your access changed. Refresh and try again.";
  revalidatePath("/studio", "layout");
  return null;
}
