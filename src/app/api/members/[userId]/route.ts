import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getTenantManager, type ManageableRole } from "@/lib/team-members";

type RoleRequest = { tenantId?: unknown; role?: unknown };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MANAGEABLE_ROLES = new Set<ManageableRole>(["admin", "editor", "viewer"]);

export async function PATCH(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const [{ userId }, body] = await Promise.all([params, request.json().catch(() => null) as Promise<RoleRequest | null>]);
  const tenantId = typeof body?.tenantId === "string" ? body.tenantId : "";
  const role = typeof body?.role === "string" && MANAGEABLE_ROLES.has(body.role as ManageableRole) ? body.role as ManageableRole : null;
  if (!UUID_PATTERN.test(userId) || !UUID_PATTERN.test(tenantId) || !role) return NextResponse.json({ error: "Choose a valid member role." }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Role changes require Supabase configuration." }, { status: 503 });
  const manager = await getTenantManager(supabase, tenantId);
  if ("error" in manager) return NextResponse.json({ error: manager.error }, { status: manager.status });
  if (manager.userId === userId) return NextResponse.json({ error: "You cannot change your own role." }, { status: 409 });

  const { data: target } = await supabase.from("tenant_memberships").select("role").eq("tenant_id", tenantId).eq("user_id", userId).maybeSingle();
  if (!target) return NextResponse.json({ error: "This member could not be found." }, { status: 404 });
  if (target.role === "owner") return NextResponse.json({ error: "The owner role is protected." }, { status: 403 });

  const { data: membership, error } = await supabase
    .from("tenant_memberships")
    .update({ role })
    .eq("tenant_id", tenantId)
    .eq("user_id", userId)
    .select("user_id,role")
    .maybeSingle();
  if (error || !membership) return NextResponse.json({ error: "The role could not be changed. Refresh and try again." }, { status: 409 });

  return NextResponse.json({ member: { id: membership.user_id, role: membership.role } });
}
