-- Run after creating viewer@campussign.demo in Supabase Auth.
-- This script is idempotent and grants read-only access to the seeded
-- Wei Education demo tenant, so the viewer can read the campaigns created by
-- seed.sql and demo-campaigns.sql without being able to author or publish.

do $$
declare
  viewer_user_id uuid;
begin
  select id into viewer_user_id
  from auth.users
  where lower(email) = 'viewer@campussign.demo'
  limit 1;

  if viewer_user_id is null then
    raise exception 'Create viewer@campussign.demo in Authentication > Users before running demo-viewer.sql';
  end if;

  insert into public.tenant_memberships (tenant_id, user_id, role)
  values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', viewer_user_id, 'viewer')
  on conflict (tenant_id, user_id) do update set role = excluded.role;
end
$$;
