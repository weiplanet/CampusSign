-- Requires one owner/admin in the seeded workspace. All changes roll back.
begin;
create temporary table actors as
select user_id as manager from public.tenant_memberships
where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and role in ('owner','admin') limit 1;
grant select on actors to authenticated;
insert into auth.users (id, email) values ('c2000000-0000-4000-8000-000000000001', 'repeat-editor@example.invalid');
insert into public.tenant_memberships (tenant_id, user_id, role)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c2000000-0000-4000-8000-000000000001', 'editor');

-- 14 December 2026 is a Monday. Toronto is five hours behind UTC until 14 March 2027.
do $$
declare
  monday constant smallint[] := '{1}';
begin
  if not public.campaign_repeats_at(null, null, null, 'nowhere', now()) then raise exception 'A notice without a repeat was hidden'; end if;
  if not public.campaign_repeats_at(monday, '08:00', '09:00', 'America/Toronto', '2026-12-14 13:00Z') then raise exception 'Hidden at its first minute'; end if;
  if public.campaign_repeats_at(monday, '08:00', '09:00', 'America/Toronto', '2026-12-14 12:59:59Z') then raise exception 'Shown early'; end if;
  if public.campaign_repeats_at(monday, '08:00', '09:00', 'America/Toronto', '2026-12-14 14:00Z') then raise exception 'Shown late'; end if;
  if public.campaign_repeats_at(monday, '08:00', '09:00', 'America/Toronto', '2026-12-15 13:30Z') then raise exception 'Shown on the wrong day'; end if;
  if not public.campaign_repeats_at(monday, '08:00', '09:00', 'America/Toronto', '2027-03-15 12:30Z') then raise exception 'Local hours moved when clocks changed'; end if;
  if not public.campaign_repeats_at('{7}', '20:00', '21:00', 'America/Toronto', '2026-12-14 01:30Z') then raise exception 'The weekday is not local'; end if;
  if public.campaign_repeats_at(monday, '08:00', '09:00', 'Nowhere/Land', '2026-12-14 13:30Z') then raise exception 'Shown in an unknown timezone'; end if;
end;
$$;

-- A TV without a connection takes a notice down at this time.
do $$
declare
  ends constant timestamptz := '2027-01-29 22:00Z';
begin
  if public.campaign_shows_until(ends, null, 'nowhere', '2026-12-14 13:30Z') <> ends then raise exception 'Wrong stop without a repeat'; end if;
  if public.campaign_shows_until(ends, '09:00', 'America/Toronto', '2026-12-14 13:30Z') <> '2026-12-14 14:00Z' then raise exception 'Wrong stop for the day'; end if;
  if public.campaign_shows_until(ends, '21:00', 'America/Toronto', '2026-12-14 01:30Z') <> '2026-12-14 02:00Z' then raise exception 'The day is not local'; end if;
  if public.campaign_shows_until('2026-12-14 13:45Z', '09:00', 'America/Toronto', '2026-12-14 13:30Z') <> '2026-12-14 13:45Z' then raise exception 'Shown past the end'; end if;
end;
$$;

create function pg_temp.repeat_of(campaign uuid) returns text language sql as $$
  select repeat_days::text || ' ' || repeat_from || ' ' || repeat_until from public.campaigns where id = campaign;
$$;
create function pg_temp.on_tv(campaign uuid) returns boolean language sql as $$
  select public.preview_screen_playback('11111111-1111-4111-8111-111111111111')::text like '%' || campaign || '%';
$$;
create temporary table ids (name text primary key, id uuid);
grant select, insert on ids to authenticated;
insert into public.screens (tenant_id, name, campus, phone_slug)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Student phones', 'Cedar Heights', 'test-repeat');
insert into ids select 'phones', id from public.screens where phone_slug = 'test-repeat';

-- An editor can plan a repeat in a draft.
select set_config('request.jwt.claim.sub', 'c2000000-0000-4000-8000-000000000001', true);
set local role authenticated;
insert into ids select 'notice', public.create_manual_campaign(
  target_tenant_id => 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', campaign_title => 'Repeat', campaign_urgency => 'emergency', campaign_timezone => 'UTC',
  campaign_starts_at => null, campaign_ends_at => null, display_seconds => 10::smallint,
  copy_blocks => '[{"languageCode":"en","languageName":"English","headline":"Every week","body":"B"}]', target_screen_ids => '{}',
  campaign_repeat_days => '{1}', campaign_repeat_from => '08:00', campaign_repeat_until => '09:00');
do $$
declare
  notice uuid := (select id from ids where name = 'notice');
begin
  if pg_temp.repeat_of(notice) <> '{1} 08:00:00 09:00:00' then raise exception 'Draft repeat was not saved'; end if;
  perform public.save_campaign_draft(notice, 'Repeat', 'emergency', 'UTC', null, null, 10::smallint,
    '[{"languageCode":"en","languageName":"English","headline":"Every week","body":"B"}]', '{}', '{2,4}', '10:00', '11:00');
  if pg_temp.repeat_of(notice) <> '{2,4} 10:00:00 11:00:00' then raise exception 'Draft repeat was not changed'; end if;
end;
$$;

select set_config('request.jwt.claim.sub', manager::text, true) from actors;
do $$
declare
  notice uuid := (select id from ids where name = 'notice');
  today smallint := extract(isodow from now() at time zone 'UTC');
  broken record;
begin
  perform public.approve_and_publish_campaign(notice, 'Repeat', 'emergency', 'UTC', now() - interval '1 hour', now() + interval '30 days', 10::smallint,
    '[{"languageCode":"en","languageName":"English","headline":"Every week","body":"B"}]',
    array['11111111-1111-4111-8111-111111111111', (select id from ids where name = 'phones')]::uuid[], array[today], '00:00', '24:00');
  if not pg_temp.on_tv(notice) then raise exception 'Repeating notice is missing from the TV'; end if;
  if (select (item->>'showsUntil')::timestamptz from jsonb_array_elements(public.preview_screen_playback('11111111-1111-4111-8111-111111111111')#>'{payload,playlist,items}') item
      where item->>'campaignId' = notice::text) is distinct from (now() at time zone 'UTC')::date::timestamp at time zone 'UTC' + interval '1 day'
    then raise exception 'The TV is not told when the notice stops'; end if;
  if public.phone_notices('test-repeat')::text not like '%Every week%' then raise exception 'Repeating notice is missing from phones'; end if;

  -- Another weekday: gone from both, even though the overall dates still apply.
  update public.campaigns set repeat_days = array[today % 7 + 1]::smallint[] where id = notice;
  if pg_temp.on_tv(notice) then raise exception 'Notice is on the TV on the wrong day'; end if;
  if public.phone_notices('test-repeat')::text like '%Every week%' then raise exception 'Notice is on phones on the wrong day'; end if;

  for broken in select * from (values
    ('no days', '{}'::smallint[], '08:00'::time, '09:00'::time), ('a day that does not exist', '{8}', '08:00', '09:00'),
    ('no times', '{1}', null, null), ('an end before its start', '{1}', '09:00', '08:00')) as bad(reason, days, opens, closes)
  loop
    begin
      perform public.set_campaign_repeat(notice, broken.days, broken.opens, broken.closes);
      raise exception 'A repeat with % was saved', broken.reason;
    exception when check_violation then null;
    end;
  end loop;
  begin
    perform public.approve_and_publish_campaign(notice, 'Unknown zone', 'normal', 'Nowhere/Land', now(), now() + interval '1 day', 10::smallint,
      '[{"languageCode":"en","languageName":"English","headline":"H","body":"B"}]', array['11111111-1111-4111-8111-111111111111']::uuid[], '{1}', '08:00', '09:00');
    raise exception 'A repeat in an unknown timezone was published';
  exception when invalid_parameter_value then null;
  end;
  if (select title from public.campaigns where id = notice) <> 'Repeat' then raise exception 'A failed publish changed the campaign'; end if;

  -- Turning the repeat off shows the notice all the time again.
  perform public.set_campaign_repeat(notice, null, null, null);
  if not pg_temp.on_tv(notice) then raise exception 'Notice without a repeat is missing'; end if;
end;
$$;
reset role;

-- Media: saved, changed and hidden the same way.
insert into public.media_assets (id, tenant_id, title, kind, mime_type, storage_path, size_bytes, created_by)
select 'c2000000-0000-4000-8000-0000000000aa', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Repeat file', 'image', 'image/png', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/repeat.png', 10, manager from actors;
set local role authenticated;
do $$
declare
  asset constant uuid := 'c2000000-0000-4000-8000-0000000000aa';
  school constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  today smallint := extract(isodow from now() at time zone 'UTC');
  phones uuid[] := array(select id from ids where name = 'phones');
  media uuid;
begin
  media := public.create_media_campaign(school, asset, 'Repeat file', 'emergency', 'UTC', now() - interval '1 hour', now() + interval '30 days', 10::smallint, phones, array[today], '00:00', '24:00');
  insert into ids values ('media', media);
  if public.phone_notices('test-repeat')::text not like '%Repeat file%' then raise exception 'Repeating media is missing from phones'; end if;
  perform public.update_media_campaign(media, school, asset, 'Repeat file', 'emergency', 'UTC', now() - interval '1 hour', now() + interval '30 days', 10::smallint, phones, array[today % 7 + 1]::smallint[], '00:00', '24:00');
  if public.phone_notices('test-repeat')::text like '%Repeat file%' then raise exception 'Media is on phones on the wrong day'; end if;
end;
$$;

-- An editor cannot change what is already published.
select set_config('request.jwt.claim.sub', 'c2000000-0000-4000-8000-000000000001', true);
do $$
begin
  perform public.set_campaign_repeat((select id from ids where name = 'media'), null, null, null);
  raise exception 'Editor changed a published repeat';
exception when raise_exception then
  if sqlerrm not like 'Not authorized%' then raise; end if;
end;
$$;
reset role;

set local role anon;
do $$
begin
  perform public.set_campaign_repeat(gen_random_uuid(), null, null, null);
  raise exception 'A visitor can call the repeat function';
exception when insufficient_privilege then null;
end;
$$;
rollback;
