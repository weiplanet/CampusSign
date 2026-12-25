-- Requires the seeded screens and one owner/admin. All changes roll back.
begin;
create temporary table actors as
select user_id as manager from public.tenant_memberships
where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and role in ('owner','admin') limit 1;
insert into public.screens (id, tenant_id, name, campus, phone_slug) values
  ('e1000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Student phones', 'Cedar Heights', 'media-cedar'),
  ('e1000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Student phones', 'Maple Grove', 'media-maple');
insert into public.media_assets (id, tenant_id, title, kind, mime_type, storage_path, size_bytes, created_by)
select f.id::uuid, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Library title', f.kind::public.media_asset_kind, f.mime,
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/' || f.file, 10, manager
from actors, (values
  ('e2000000-0000-4000-8000-000000000001', 'image', 'image/png', 'poster.png'),
  ('e2000000-0000-4000-8000-000000000002', 'document', 'application/pdf', 'guide.pdf')
) as f(id, kind, mime, file);
insert into public.media_asset_pages (asset_id, page_number, storage_path, size_bytes, width, height)
select 'e2000000-0000-4000-8000-000000000002', n, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/guide-' || n || '.png', 10, 800, 1000
from generate_series(1, 2) n;

select set_config('request.jwt.claim.sub', manager::text, true) from actors;
set local role authenticated;
select public.create_media_campaign('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', asset::uuid, title, 'normal', 'UTC',
  now() + starts::interval, now() + ends::interval, 10::smallint, array[screen::uuid])
from (values
  ('e2000000-0000-4000-8000-000000000001', 'Poster', '-1 minute', '1 hour', 'e1000000-0000-4000-8000-000000000001'),
  ('e2000000-0000-4000-8000-000000000002', 'Guide', '-1 minute', '1 hour', 'e1000000-0000-4000-8000-000000000001'),
  ('e2000000-0000-4000-8000-000000000001', 'Not yet', '1 hour', '2 hours', 'e1000000-0000-4000-8000-000000000001'),
  ('e2000000-0000-4000-8000-000000000001', 'TV only', '-1 minute', '1 hour', '11111111-1111-4111-8111-111111111111')
) as f(asset, title, starts, ends, screen);
do $$
begin
  perform public.phone_media_file('media-cedar', 'x');
  raise exception 'Staff can look up storage paths through the phone page';
exception when insufficient_privilege then null;
end;
$$;
reset role;

create temporary table shown (title text, key text);
grant select, insert on shown to anon, service_role;
set local role anon;
do $$
declare
  page jsonb := public.phone_notices('media-cedar');
begin
  if jsonb_array_length(page->'notices') <> 2 or page#>>'{notices,0,media,title}' <> 'Poster' or page#>>'{notices,1,media,title}' <> 'Guide'
    or jsonb_array_length(page#>'{notices,1,media,pages}') <> 2 then raise exception 'Wrong media on the phone page: %', page; end if;
  if page::text ~ '[0-9a-f]{8}-[0-9a-f]{4}-' or page::text like '%Library title%' or page::text like '%.png%' then
    raise exception 'Phone page exposes internal details: %', page; end if;
  if jsonb_array_length(public.phone_notices('media-maple')->'notices') <> 0 then raise exception 'Media shown at another school'; end if;
  insert into shown select item#>>'{media,title}', item#>>'{media,key}' from jsonb_array_elements(page->'notices') item;
  begin
    perform public.phone_media_file('media-cedar', 'x');
    raise exception 'Visitors can look up storage paths';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.phone_live_items('media-cedar');
    raise exception 'Visitors can list record ids';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

set local role service_role;
do $$
declare
  poster text := (select key from shown where title = 'Poster');
  guide text := (select key from shown where title = 'Guide');
begin
  if public.phone_media_file('media-cedar', poster)->>'storagePath' not like '%/poster.png' then raise exception 'Poster not found'; end if;
  if public.phone_media_file('media-cedar', guide, 2)->>'storagePath' not like '%/guide-2.png' then raise exception 'PDF page not found'; end if;
  if public.phone_media_file('media-cedar', guide) is not null then raise exception 'Original PDF is public'; end if;
  if public.phone_media_file('media-cedar', guide, 3) is not null then raise exception 'Missing page has a file'; end if;
  if public.phone_media_file('media-maple', poster) is not null then raise exception 'File opens through another school'; end if;
end;
$$;
reset role;

update public.campaigns set status = 'draft' where title = 'Poster' and media_asset_id = 'e2000000-0000-4000-8000-000000000001';
update public.campaigns set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 second'
where title = 'Guide' and media_asset_id = 'e2000000-0000-4000-8000-000000000002';
do $$
begin
  if exists (select 1 from shown where public.phone_media_file('media-cedar', key, case when title = 'Guide' then 1 end) is not null)
    then raise exception 'File still opens after its notice was taken down or ended'; end if;
end;
$$;
rollback;
