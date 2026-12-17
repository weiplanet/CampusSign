import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AppRole } from "@/lib/studio-data";

export type ManageableRole = "admin" | "editor" | "viewer";

export type StudioMember = {
  id: string;
  email: string;
  name: string;
  role: AppRole;
  status: "active" | "invited";
  joinedAt: string;
  isCurrentUser: boolean;
};

type ServerSupabase = NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;

export async function getTenantManager(supabase: ServerSupabase, tenantId: string) {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return { error: "Sign in to manage users.", status: 401 } as const;

  const { data: membership, error: membershipError } = await supabase
    .from("tenant_memberships")
    .select("role")
    .eq("tenant_id", tenantId)
    .eq("user_id", authData.user.id)
    .maybeSingle();
  if (membershipError) return { error: "User permissions could not be checked.", status: 500 } as const;
  if (membership?.role !== "owner" && membership?.role !== "admin") return { error: "Only owners and admins can manage users.", status: 403 } as const;

  return { userId: authData.user.id, role: membership.role as "owner" | "admin" } as const;
}

export async function getStudioMembers(tenantId: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { members: [] as StudioMember[], currentUserId: null, invitesConfigured: false, error: "User management is not available in this demo workspace." };

  const [{ data: authData }, { data: memberships, error }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("tenant_memberships").select("user_id,role,created_at").eq("tenant_id", tenantId).order("created_at"),
  ]);
  if (error) return { members: [] as StudioMember[], currentUserId: authData.user?.id ?? null, invitesConfigured: Boolean(createSupabaseAdminClient()), error: error.message };

  const admin = createSupabaseAdminClient();
  const authUsers = admin
    ? await Promise.all((memberships ?? []).map(async (membership) => {
        const { data } = await admin.auth.admin.getUserById(membership.user_id);
        return data.user ?? null;
      }))
    : (memberships ?? []).map(() => null);

  const roleOrder: Record<AppRole, number> = { owner: 0, admin: 1, editor: 2, viewer: 3 };
  const members = (memberships ?? []).map((membership, index) => {
    const user = authUsers[index];
    const email = user?.email ?? `Member ${membership.user_id.slice(0, 8)}`;
    const metadataName = user?.user_metadata?.full_name ?? user?.user_metadata?.name;
    return {
      id: membership.user_id,
      email,
      name: typeof metadataName === "string" && metadataName.trim() ? metadataName.trim() : email.split("@")[0],
      role: membership.role as AppRole,
      status: user?.email_confirmed_at ? "active" : "invited",
      joinedAt: membership.created_at,
      isCurrentUser: membership.user_id === authData.user?.id,
    } satisfies StudioMember;
  }).toSorted((left, right) => roleOrder[left.role] - roleOrder[right.role] || left.email.localeCompare(right.email));

  return { members, currentUserId: authData.user?.id ?? null, invitesConfigured: Boolean(admin), error: null as string | null };
}
