import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActivePlayerPayload } from "@/lib/playback";

export const deviceCookie = "campussign-display";

export function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function deviceHash() {
  const token = (await cookies()).get(deviceCookie)?.value;
  return token && /^[a-f0-9]{64}$/.test(token) ? digest(token) : null;
}

export async function authorizedPlayback(
  client: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
  screenId: string,
  heartbeat = false,
) {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(screenId)) return null;
  const { data: claims } = await client.auth.getClaims();
  const preview = Boolean(claims?.claims);
  const hash = preview ? null : await deviceHash();
  if (!preview && !hash) return null;
  const supabase = preview ? client : createSupabaseAdminClient();
  if (!supabase) throw new Error("Display service is not configured.");
  const { data, error } = preview
    ? await supabase.rpc("preview_screen_playback", { target_screen_id: screenId })
    : await supabase.rpc("device_playback", { target_screen_id: screenId, device_hash: hash, heartbeat });
  if (error) throw new Error("Playback temporarily unavailable.");
  if (!data?.tenantId || data.payload?.screen?.id !== screenId) return null;
  return { supabase, tenantId: data.tenantId as string, payload: data.payload as ActivePlayerPayload, preview };
}
