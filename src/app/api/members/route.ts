import { NextResponse } from "next/server";
import { createSupabaseAdminClient, findSupabaseUserByEmail } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getTenantManager } from "@/lib/team-members";
import { validOrigin } from "@/lib/config-health";

type InviteRequest = { tenantId?: unknown; email?: unknown; role?: unknown };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as InviteRequest | null;
  const tenantId = typeof body?.tenantId === "string" ? body.tenantId : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = body?.role === "editor" || body?.role === "viewer" ? body.role : null;
  if (!UUID_PATTERN.test(tenantId) || !EMAIL_PATTERN.test(email) || email.length > 254 || !role) {
    return NextResponse.json({ error: "Enter a valid email and choose editor or viewer access." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "User invitations require Supabase configuration." }, { status: 503 });
  const manager = await getTenantManager(supabase, tenantId);
  if ("error" in manager) return NextResponse.json({ error: manager.error }, { status: manager.status });

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Add SUPABASE_SERVICE_ROLE_KEY to enable invitations." }, { status: 503 });

  const lookup = await findSupabaseUserByEmail(admin, email);
  if (lookup.error) return NextResponse.json({ error: "The user directory could not be checked. Try again." }, { status: 502 });

  let authUser = lookup.user;
  let createdInvitation = false;
  if (authUser) {
    const { data: existingMembership } = await supabase.from("tenant_memberships").select("user_id").eq("tenant_id", tenantId).eq("user_id", authUser.id).maybeSingle();
    if (existingMembership) return NextResponse.json({ error: "That user already belongs to this workspace." }, { status: 409 });
  } else {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
    if (!siteUrl || !validOrigin(siteUrl)) {
      return NextResponse.json({ error: "Configure NEXT_PUBLIC_SITE_URL before sending invitation emails." }, { status: 503 });
    }
    const { data: inviteData, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${siteUrl}/accept-invite`,
      data: { invited_to_tenant: tenantId },
    });
    if (inviteError || !inviteData.user) return NextResponse.json({ error: "The invitation could not be sent. Check the email configuration and try again." }, { status: 502 });
    authUser = inviteData.user;
    createdInvitation = true;
  }

  const { error: membershipError } = await supabase.from("tenant_memberships").insert({
    tenant_id: tenantId,
    user_id: authUser.id,
    role,
  });
  if (membershipError) {
    if (createdInvitation) await admin.auth.admin.deleteUser(authUser.id);
    return NextResponse.json({ error: "The invitation was not saved. Try again." }, { status: 500 });
  }

  return NextResponse.json({ member: { id: authUser.id, email, role, status: authUser.email_confirmed_at ? "active" : "invited" } }, { status: 201 });
}
