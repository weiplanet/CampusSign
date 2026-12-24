-- Requires the seeded screens and one owner/admin. All changes roll back.
begin;
create temporary table actors as
select user_id as manager, 'c0000000-0000-4000-8000-000000000009'::uuid as editor from public.tenant_memberships
where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and role in ('owner','admin') limit 1;
grant select on actors to authenticated;
insert into auth.users (id, email) values ('c0000000-0000-4000-8000-000000000009', 'phone-editor@example.invalid');
insert into public.tenant_memberships (tenant_id, user_id, role)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c0000000-0000-4000-8000-000000000009', 'editor');

select set_config('request.jwt.claim.sub', editor::text, true) from actors;
set local role authenticated;
do $$
begin
  insert into public.screens (tenant_id, name, campus, phone_slug)
  values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Student phones', 'Cedar Heights', 'test-cedar');
  raise exception 'Editor added a phone page';
exception when insufficient_privilege then null;
end;
$$;
reset role;

select set_config('request.jwt.claim.sub', manager::text, true) from actors;
set local role authenticated;
insert into public.screens (tenant_id, name, campus, phone_slug) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Student phones', 'Cedar Heights', 'test-cedar'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Student phones', 'Maple Grove', 'test-maple');
do $$
begin
  begin
    insert into public.screens (tenant_id, name, campus, phone_slug)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Student phones', 'Other', 'test-cedar');
    raise exception 'Two schools share a link';
  exception when unique_violation then null;
  end;
  begin
    insert into public.screens (tenant_id, name, campus, phone_slug)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Student phones', 'Other', 'Not/valid');
    raise exception 'Invalid link accepted';
  exception when check_violation then null;
  end;
  begin
    update public.screens set phone_slug = 'test-changed' where phone_slug = 'test-cedar';
    raise exception 'A shared link was changed';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

create temporary table pages as select id, phone_slug from public.screens where phone_slug like 'test-%';
grant select on pages to authenticated;
-- Everything here but the first must stay off the Cedar Heights page.
insert into public.campaigns (id, tenant_id, title, urgency, timezone, status, starts_at, ends_at, created_by, published_at)
select f.id::uuid, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Internal title', 'normal', 'America/Vancouver',
  f.status::public.campaign_status, now() + f.starts::interval, now() + f.ends::interval, manager, now()
from actors, (values
  ('d0000000-0000-4000-8000-000000000001', 'draft', '-1 hour', '1 hour'),
  ('d0000000-0000-4000-8000-000000000002', 'published', '-1 hour', '1 hour'),
  ('d0000000-0000-4000-8000-000000000003', 'published', '1 hour', '2 hours'),
  ('d0000000-0000-4000-8000-000000000004', 'published', '-2 hours', '-1 hour'),
  ('d0000000-0000-4000-8000-000000000005', 'draft', '-1 hour', '1 hour')
) as f(id, status, starts, ends);
insert into public.campaign_variants (campaign_id, language_code, language_name, headline, body)
select id, 'en', 'English', 'Hidden ' || right(id::text, 1), 'Body' from public.campaigns where id::text like 'd0000000%';
-- The live one plays on a TV and at Maple Grove only.
insert into public.campaign_targets (campaign_id, screen_id)
select c.id, p.id from public.campaigns c join pages p
  on p.phone_slug = case when right(c.id::text, 1) = '2' then 'test-maple' else 'test-cedar' end
where c.id::text like 'd0000000%';
insert into public.campaign_targets (campaign_id, screen_id)
values ('d0000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111');

set local role authenticated;
select public.approve_and_publish_campaign(
  target_campaign_id => 'd0000000-0000-4000-8000-000000000001', campaign_title => 'Internal title', campaign_urgency => 'important',
  campaign_timezone => 'UTC', campaign_starts_at => now() - interval '1 minute', campaign_ends_at => now() + interval '1 hour', display_seconds => 10::smallint,
  copy_blocks => '[{"languageCode":"en","languageName":"English","headline":"Shown","body":"B"},{"languageCode":"fr","languageName":"French","headline":"Affiché","body":"B"}]',
  target_screen_ids => array(select id from pages where phone_slug = 'test-cedar'));
reset role;

set local role anon;
do $$
declare
  page jsonb := public.phone_notices('test-cedar');
begin
  if page->>'school' <> 'Cedar Heights' or jsonb_array_length(page->'notices') <> 1
    or page#>>'{notices,0,variants,0,headline}' <> 'Shown'
    or jsonb_array_length(page#>'{notices,0,variants}') <> 2 then raise exception 'Wrong notices on the phone page: %', page; end if;
  if page::text like '%Internal title%' or page::text ~ '[0-9a-f]{8}-[0-9a-f]{4}-' then raise exception 'Phone page exposes internal details'; end if;
  if public.phone_notices('test-maple')#>>'{notices,0,variants,0,headline}' <> 'Hidden 2' then raise exception 'Wrong notices at the other school'; end if;
  if public.phone_notices('missing') is not null or public.phone_notices(null) is not null then raise exception 'Unknown link has a page'; end if;
end;
$$;
reset role;

set local role authenticated;
update public.campaigns set status = 'draft' where id = 'd0000000-0000-4000-8000-000000000001';
delete from public.screens where phone_slug = 'test-maple';
do $$
begin
  if jsonb_array_length(public.phone_notices('test-cedar')->'notices') <> 0 then raise exception 'Taken down notice is still on phones'; end if;
  if public.phone_notices('test-maple') is not null then raise exception 'Removed phone page still opens'; end if;
end;
$$;
-- The school can bring its own link back, but cannot see who holds the others.
insert into public.screens (tenant_id, name, campus, phone_slug)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Student phones', 'Maple Grove', 'test-maple');
delete from public.screens where phone_slug = 'test-maple';
do $$
begin
  perform 1 from public.phone_links;
  raise exception 'Reserved links are readable';
exception when insufficient_privilege then null;
end;
$$;
reset role;

insert into public.tenants (id, name, timezone) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Other workspace', 'UTC'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Closed workspace', 'UTC');
insert into public.screens (tenant_id, name, campus, phone_slug)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Student phones', 'Closed', 'test-closed');
delete from public.tenants where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
do $$
declare
  link text;
begin
  foreach link in array array['test-maple', 'test-closed'] loop
    begin
      insert into public.screens (tenant_id, name, campus, phone_slug)
      values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Student phones', 'Other', link);
      raise exception 'Another workspace took over the link %', link;
    exception when unique_violation then null;
    end;
  end loop;
end;
$$;
rollback;
