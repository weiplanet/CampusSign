insert into public.tenants (id, name, timezone)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Wei Education', 'America/Vancouver')
on conflict (id) do update set name = excluded.name, timezone = excluded.timezone;

insert into public.screens (id, tenant_id, name, campus, location, tags, orientation)
values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Main entrance', 'Vancouver', 'Broadway building · Ground floor', array['Entrance','Public'], 'landscape'),
  ('22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Student lounge', 'Vancouver', 'Broadway building · Level 2', array['Student lounge','Students'], 'landscape'),
  ('33333333-3333-4333-8333-333333333333', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Reception', 'Toronto', 'University Avenue · Ground floor', array['Reception','Public'], 'portrait')
on conflict (id) do nothing;

-- After creating the invited demo user in Supabase Auth, grant membership with:
-- insert into public.tenant_memberships (tenant_id, user_id, role)
-- values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '<auth-user-uuid>', 'owner');
