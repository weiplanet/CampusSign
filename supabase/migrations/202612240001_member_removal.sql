-- Let owners and admins remove people from a workspace. The owner is protected,
-- and nobody can remove themselves. The person's account and past work remain.
create policy "owners and admins remove non-owner memberships" on public.tenant_memberships
for delete to authenticated
using (
  public.has_tenant_role(tenant_id, array['owner','admin']::public.app_role[])
  and user_id <> auth.uid()
  and role <> 'owner'
);
