-- Requires one owner/admin in the seeded workspace. All changes roll back.
begin;
select set_config('request.jwt.claim.sub', user_id::text, true) from public.tenant_memberships
where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and role in ('owner','admin') limit 1;
-- A TV and a phone page of its own, so nothing else is on.
insert into public.screens (id, tenant_id, name, campus, phone_slug) values
  ('e8000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Quiet TV', 'Cedar Heights', null),
  ('e8000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Quiet phones', 'Cedar Heights', 'test-standby');
insert into public.media_assets (id, tenant_id, title, kind, storage_path, mime_type, size_bytes)
values ('e8000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Campus photo', 'image',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/standby.png', 'image/png', 1);

create temporary table ids (name text primary key, id uuid);
grant select, insert on ids to authenticated;
create function pg_temp.id_of(wanted text) returns uuid language sql as $$ select id from ids where name = wanted $$;
create function pg_temp.on_tv() returns text language sql as $$
  select coalesce(string_agg(item->>'title', ',' order by item->>'title'), '')
  from jsonb_array_elements(public.preview_screen_playback('e8000000-0000-4000-8000-000000000001')#>'{payload,playlist,items}') item;
$$;
create function pg_temp.next_on_tv() returns text language sql as $$
  select coalesce(string_agg(item->>'title', ',' order by item->>'title'), '')
  from jsonb_array_elements(public.preview_screen_playback('e8000000-0000-4000-8000-000000000001')#>'{payload,playlist,nextItems}') item;
$$;
create function pg_temp.on_phones() returns text language sql as $$
  select coalesce(string_agg(coalesce(notice#>>'{media,title}', notice#>>'{variants,0,headline}'), ',' order by notice::text), '')
  from jsonb_array_elements(public.phone_notices('test-standby')->'notices') notice;
$$;
create function pg_temp.publish(campaign uuid, title text, urgency text) returns uuid language sql as $$
  select public.approve_and_publish_campaign(campaign, title, urgency, 'UTC', now() - interval '1 hour', now() + interval '1 hour', 10::smallint,
    jsonb_build_array(jsonb_build_object('languageCode', 'en', 'languageName', 'English', 'headline', title, 'body', 'B')),
    '{e8000000-0000-4000-8000-000000000001,e8000000-0000-4000-8000-000000000002}', null, null, null);
$$;

set local role authenticated;
insert into ids select 'welcome', public.create_manual_campaign('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Welcome', 'standby', 'UTC', null, null,
  10::smallint, '[{"languageCode":"en","languageName":"English","headline":"Welcome","body":"B"}]', '{}', null, null, null);
insert into ids select 'closed', public.create_manual_campaign('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Closed', 'normal', 'UTC', null, null,
  10::smallint, '[{"languageCode":"en","languageName":"English","headline":"Closed","body":"B"}]', '{}', null, null, null);
insert into ids select 'photo', public.create_media_campaign('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'e8000000-0000-4000-8000-000000000003', 'Photo', 'standby',
  'UTC', now() - interval '1 hour', now() + interval '1 hour', 10::smallint,
  '{e8000000-0000-4000-8000-000000000001,e8000000-0000-4000-8000-000000000002}', null, null, null);
select public.save_campaign_draft(pg_temp.id_of('welcome'), 'Welcome', 'standby', 'UTC', null, null,
  10::smallint, '[{"languageCode":"en","languageName":"English","headline":"Welcome","body":"B"}]', '{}', null, null, null);
select pg_temp.publish(pg_temp.id_of('welcome'), 'Welcome', 'standby');
do $$
begin
  if pg_temp.on_tv() <> 'Photo,Welcome' then raise exception 'Standby is not on a quiet TV: %', pg_temp.on_tv(); end if;
  if pg_temp.next_on_tv() <> '' then raise exception 'A TV is told twice what is on: %', pg_temp.next_on_tv(); end if;
  if pg_temp.on_phones() not like '%Photo%' or pg_temp.on_phones() not like '%Welcome%' then raise exception 'Standby is not on a quiet phone page: %', pg_temp.on_phones(); end if;

  perform pg_temp.publish(pg_temp.id_of('closed'), 'Closed', 'normal');
  if pg_temp.on_tv() <> 'Closed' then raise exception 'Standby plays beside a notice: %', pg_temp.on_tv(); end if;
  -- A TV that goes offline now can move on to these.
  if pg_temp.next_on_tv() <> 'Photo,Welcome' then raise exception 'A TV is not told what is next: %', pg_temp.next_on_tv(); end if;
  if pg_temp.on_phones() <> 'Closed' then raise exception 'Standby is listed beside a notice: %', pg_temp.on_phones(); end if;

  -- A notice can be changed to standby and back.
  perform pg_temp.publish(pg_temp.id_of('closed'), 'Closed', 'standby');
  if pg_temp.on_tv() <> 'Closed,Photo,Welcome' then raise exception 'Changing to standby did not work: %', pg_temp.on_tv(); end if;
  perform public.update_media_campaign(pg_temp.id_of('photo'), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'e8000000-0000-4000-8000-000000000003', 'Photo', 'emergency',
    'UTC', now() - interval '1 hour', now() + interval '1 hour', 10::smallint, '{e8000000-0000-4000-8000-000000000001}', null, null, null);
  if pg_temp.on_tv() <> 'Photo' then raise exception 'Changing from standby did not work: %', pg_temp.on_tv(); end if;

  begin
    perform pg_temp.publish(pg_temp.id_of('closed'), 'Closed', 'loud');
    raise exception 'An unknown priority was saved';
  exception when raise_exception then
    if sqlerrm <> 'Campaign fields are invalid' then raise; end if;
  end;
end;
$$;
insert into public.notice_templates (tenant_id, name, urgency, display_duration_seconds, copy_blocks)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Standby wording', 'standby', 10, '[{"languageCode":"en","languageName":"English","headline":"Hi","body":"B"}]');
reset role;

-- A standby file cannot be opened from a phone while another notice hides it.
do $$
declare
  photo constant text := left(encode(sha256(convert_to(pg_temp.id_of('photo')::text || ':e8000000-0000-4000-8000-000000000003', 'UTF8')), 'hex'), 32);
begin
  update public.campaigns set urgency = 'standby', priority = -1 where id = pg_temp.id_of('photo');
  insert into public.campaign_targets (campaign_id, screen_id)
  values (pg_temp.id_of('photo'), 'e8000000-0000-4000-8000-000000000002') on conflict do nothing;
  if public.phone_media_file('test-standby', photo) is null then raise exception 'A listed standby file does not open'; end if;
  update public.campaigns set urgency = 'normal', priority = 0 where id = pg_temp.id_of('closed');
  if public.phone_media_file('test-standby', photo) is not null then raise exception 'A hidden standby file opens'; end if;
end;
$$;
rollback;
