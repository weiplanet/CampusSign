-- Transactional RLS smoke test. Run after migrations, seed.sql, and demo membership setup.
-- The cross-tenant fixture and all test changes are rolled back.

begin;

create temporary table test_actor as
select user_id
from public.tenant_memberships
where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  and role in ('owner', 'admin')
limit 1;

do $$
begin
  if not exists (select 1 from test_actor) then
    raise exception 'Create the invited owner/admin membership before running this test';
  end if;
end;
$$;

insert into public.tenants (id, name, timezone)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'RLS isolation fixture', 'America/Vancouver');

insert into public.screens (id, tenant_id, name, campus, location, tags, orientation)
values ('44444444-4444-4444-8444-444444444444', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Hidden fixture', 'Fixture campus', '', '{}', 'landscape');

insert into public.campaigns (
  id, tenant_id, title, urgency, timezone, display_duration_seconds,
  status, starts_at, ends_at, created_by
)
select
  '55555555-5555-4555-8555-555555555555',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Published permission fixture',
  'normal',
  'America/Vancouver',
  12,
  'published',
  now() - interval '1 hour',
  now() + interval '1 hour',
  user_id
from test_actor;

insert into public.campaign_variants (
  id, campaign_id, language_code, language_name, headline, body
)
values (
  '77777777-7777-4777-8777-777777777777',
  '55555555-5555-4555-8555-555555555555',
  'en',
  'English',
  'Published fixture',
  'Published fixture body'
);

select set_config('request.jwt.claim.sub', user_id::text, true) from test_actor;
set local role authenticated;

do $$
declare
  affected_rows bigint;
begin
  update public.tenant_memberships
  set role = 'admin'
  where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    and user_id = auth.uid();
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'Owner changed their own protected membership';
  end if;

  update public.tenants set name = 'Settings test', timezone = 'Europe/Paris', default_language_code = 'fr'
  where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if not found then raise exception 'Manager could not update workspace settings'; end if;

  update public.tenants set name = 'Cross-tenant edit' where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  if found then raise exception 'Manager changed another workspace'; end if;

  begin
    update public.tenants set timezone = 'Invalid/Timezone' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    raise exception 'Invalid timezone accepted';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;

update public.tenant_memberships membership
set role = 'editor'
from test_actor actor
where membership.tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  and membership.user_id = actor.user_id;

select set_config('request.jwt.claim.sub', user_id::text, true) from test_actor;
set local role authenticated;

do $$
declare
  affected_rows bigint;
begin
  if not exists (select 1 from public.tenants where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
    raise exception 'Member cannot read the seeded tenant';
  end if;

  update public.tenants set name = 'Editor changed settings' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if found then raise exception 'Editor updated workspace settings'; end if;

  if exists (select 1 from public.tenants where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') then
    raise exception 'Cross-tenant tenant row is visible';
  end if;

  if exists (select 1 from public.screens where id = '44444444-4444-4444-8444-444444444444') then
    raise exception 'Cross-tenant screen row is visible';
  end if;

  update public.campaigns
  set published_at = now()
  where id = '55555555-5555-4555-8555-555555555555';
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'Editor updated a published campaign';
  end if;

  update public.campaigns
  set status = 'draft'
  where id = '55555555-5555-4555-8555-555555555555';
  if found then raise exception 'Editor took down a published campaign'; end if;

  delete from public.campaigns where id = '55555555-5555-4555-8555-555555555555';
  if found then raise exception 'Editor deleted a campaign'; end if;

  begin
    insert into public.campaigns (
      tenant_id, title, urgency, timezone, display_duration_seconds,
      status, starts_at, ends_at, created_by
    )
    values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'Editor publishing bypass fixture',
      'normal',
      'America/Vancouver',
      12,
      'published',
      now() - interval '1 hour',
      now() + interval '1 hour',
      auth.uid()
    );
    raise exception 'Editor inserted a published campaign';
  exception when insufficient_privilege then
    null;
  end;

  update public.campaign_variants
  set headline = 'Editor changed published copy'
  where id = '77777777-7777-4777-8777-777777777777';
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'Editor updated a published campaign variant';
  end if;

  begin
    insert into public.campaign_targets (campaign_id, screen_id)
    values (
      '55555555-5555-4555-8555-555555555555',
      '11111111-1111-4111-8111-111111111111'
    );
    raise exception 'Editor targeted a published campaign';
  exception when insufficient_privilege then
    null;
  end;

  begin
    insert into public.campaign_variants (
      campaign_id, language_code, language_name, headline, body
    )
    values (
      '55555555-5555-4555-8555-555555555555',
      'fr',
      'French',
      'Ajout interdit',
      'Un éditeur ne peut pas ajouter de langue à une campagne publiée.'
    );
    raise exception 'Editor added a variant to a published campaign';
  exception when insufficient_privilege then
    null;
  end;

  insert into public.campaigns (
    id, tenant_id, title, urgency, timezone, display_duration_seconds, status, created_by
  )
  values (
    '66666666-6666-4666-8666-666666666666',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'Editable draft campaign fixture',
    'normal',
    'America/Vancouver',
    12,
    'draft',
    auth.uid()
  );

  update public.campaigns
  set title = 'Editor updated draft campaign fixture'
  where id = '66666666-6666-4666-8666-666666666666';

  if not exists (
    select 1 from public.campaigns
    where id = '66666666-6666-4666-8666-666666666666'
      and title = 'Editor updated draft campaign fixture'
  ) then
    raise exception 'Editor could not update a draft campaign';
  end if;

  insert into public.campaign_variants (
    campaign_id, language_code, language_name, headline, body
  )
  values (
    '66666666-6666-4666-8666-666666666666',
    'fr',
    'French',
    'Brouillon modifiable',
    'Un éditeur peut ajouter une deuxième langue à un brouillon.'
  );

  if not exists (
    select 1 from public.campaign_variants
    where campaign_id = '66666666-6666-4666-8666-666666666666'
      and language_code = 'fr'
  ) then
    raise exception 'Editor could not add a second language to a draft campaign';
  end if;
end;
$$;

reset role;

update public.tenant_memberships membership
set role = 'admin'
from test_actor actor
where membership.tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  and membership.user_id = actor.user_id;
insert into public.campaign_targets (campaign_id, screen_id)
values ('55555555-5555-4555-8555-555555555555', '11111111-1111-4111-8111-111111111111');
set local role authenticated;

do $$
declare
  campaign constant uuid := '55555555-5555-4555-8555-555555555555';
  screen constant uuid := '11111111-1111-4111-8111-111111111111';
begin
  if not public.preview_screen_playback(screen)::text like '%' || campaign::text || '%' then
    raise exception 'Published fixture is not playing';
  end if;

  update public.campaigns
  set status = 'draft', approved_by = null, approved_at = null, published_at = null, updated_at = now()
  where id = campaign and status = 'published';
  if not found then raise exception 'Admin could not take down a campaign'; end if;
  if public.preview_screen_playback(screen)::text like '%' || campaign::text || '%' then
    raise exception 'Campaign kept playing after it was taken down';
  end if;

  delete from public.campaigns where id = campaign;
  if not found then raise exception 'Admin could not delete a campaign'; end if;
  if exists (select 1 from public.playlist_items where campaign_id = campaign)
    or exists (select 1 from public.campaign_variants where campaign_id = campaign) then
    raise exception 'Deleting a campaign left its playlist entry or copy behind';
  end if;
end;
$$;

reset role;

-- Removing members and screens. The test actor is an admin here.
insert into auth.users (id, email) values
  ('c0000000-0000-4000-8000-000000000001', 'other-owner@example.invalid'),
  ('c0000000-0000-4000-8000-000000000002', 'other-admin@example.invalid'),
  ('c0000000-0000-4000-8000-000000000003', 'editor@example.invalid'),
  ('c0000000-0000-4000-8000-000000000004', 'other-workspace@example.invalid');
insert into public.tenant_memberships (tenant_id, user_id, role) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c0000000-0000-4000-8000-000000000001', 'owner'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c0000000-0000-4000-8000-000000000002', 'admin'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c0000000-0000-4000-8000-000000000003', 'editor'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'c0000000-0000-4000-8000-000000000004', 'viewer');
insert into public.campaigns (id, tenant_id, title, urgency, timezone, display_duration_seconds, status, starts_at, ends_at, created_by)
select '55555555-5555-4555-8555-555555555556', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Screen removal fixture', 'normal',
  'America/Vancouver', 12, 'published', now() - interval '1 hour', now() + interval '1 hour', user_id from test_actor;
insert into public.campaign_targets (campaign_id, screen_id)
values ('55555555-5555-4555-8555-555555555556', '11111111-1111-4111-8111-111111111111');

select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000003', true);
set local role authenticated;
do $$
begin
  delete from public.tenant_memberships where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if found then raise exception 'Editor removed a member'; end if;
  delete from public.screens where id = '11111111-1111-4111-8111-111111111111';
  if found then raise exception 'Editor removed a screen'; end if;
end;
$$;
reset role;

select set_config('request.jwt.claim.sub', user_id::text, true) from test_actor;
set local role authenticated;
do $$
begin
  delete from public.tenant_memberships where user_id = auth.uid();
  if found then raise exception 'Admin removed their own membership'; end if;
  delete from public.tenant_memberships where user_id = 'c0000000-0000-4000-8000-000000000001';
  if found then raise exception 'Admin removed an owner'; end if;
  delete from public.tenant_memberships where user_id = 'c0000000-0000-4000-8000-000000000002';
  if not found then raise exception 'Admin could not remove another admin'; end if;
  delete from public.tenant_memberships where user_id = 'c0000000-0000-4000-8000-000000000003';
  if not found then raise exception 'Admin could not remove an editor'; end if;
  delete from public.screens where id = '44444444-4444-4444-8444-444444444444';
  if found then raise exception 'Admin removed a screen in another workspace'; end if;
  delete from public.screens where id = '11111111-1111-4111-8111-111111111111';
  if not found then raise exception 'Admin could not remove a screen'; end if;
  if exists (select 1 from public.playlists where screen_id = '11111111-1111-4111-8111-111111111111')
    or not exists (select 1 from public.campaigns where id = '55555555-5555-4555-8555-555555555556') then
    raise exception 'Removing a screen kept its playlist or deleted a campaign';
  end if;
  delete from public.tenant_memberships where user_id = 'c0000000-0000-4000-8000-000000000004';
end;
$$;
reset role;

do $$
begin
  if not exists (select 1 from public.tenant_memberships where user_id = 'c0000000-0000-4000-8000-000000000004') then
    raise exception 'Admin removed a member of another workspace';
  end if;
end;
$$;

-- A removed member loses access even with a session that is still valid.
select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000003', true);
set local role authenticated;
do $$
begin
  if exists (select 1 from public.campaigns) or exists (select 1 from public.screens) then
    raise exception 'Removed member can still read the workspace';
  end if;
end;
$$;

reset role;
rollback;
