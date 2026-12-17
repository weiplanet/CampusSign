-- Transactional direct-API regression checks. Requires the seeded owner/admin.
begin;
select set_config('request.jwt.claim.sub', user_id::text, true) from public.tenant_memberships
where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and role in ('owner','admin') limit 1;

insert into public.tenants(id, name) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Other school');
insert into public.media_assets(id, tenant_id, title, kind, mime_type, storage_path, size_bytes)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  'Other image', 'image', 'image/png', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/other.png', 100);

set local role authenticated;
do $$
declare
  school constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  document constant uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  prefix constant text := school::text || '/' || document::text;
  screens constant uuid[] := array['11111111-1111-4111-8111-111111111111']::uuid[];
  campaign uuid;
begin
  begin
    insert into public.campaigns(tenant_id, title, timezone, created_by, media_asset_id)
    values (school, 'Other school media', 'UTC', auth.uid(), 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');
    raise exception 'Cross-workspace media was accepted';
  exception when insufficient_privilege then null;
  end;

  perform public.create_document_asset(document, school, 'Visitor guide', prefix || '/source.pdf', 500,
    jsonb_build_array(jsonb_build_object('pageNumber', 1, 'storagePath', prefix || '/pages/0001.png',
      'sizeBytes', 100, 'width', 1280, 'height', 720)));
  campaign := public.create_media_campaign(school, document, 'Open house', 'normal', 'UTC',
    now(), now() + interval '1 day', 12::smallint, screens);
  perform public.update_media_campaign(campaign, school, document, 'Visitor night', 'normal', 'UTC',
    now(), now() + interval '2 days', 15::smallint, screens);
  if not exists (select 1 from public.campaigns where id = campaign and title = 'Visitor night')
    then raise exception 'Manager could not update a media schedule'; end if;
end;
$$;
reset role;

update public.tenant_memberships set role = 'editor' where user_id = auth.uid()
and tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local role authenticated;
do $$
declare
  document constant uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  prefix constant text := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/';
begin
  -- An editor may still upload a new PDF through the supported atomic path.
  perform public.create_document_asset('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'Editor upload', prefix || 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee/source.pdf', 500,
    jsonb_build_array(jsonb_build_object('pageNumber', 1,
      'storagePath', prefix || 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee/pages/0001.png',
      'sizeBytes', 100, 'width', 1280, 'height', 720)));
  begin
    update public.media_assets set storage_path = prefix || 'replacement.pdf' where id = document;
    raise exception 'Editor could replace scheduled media';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.media_asset_pages(asset_id, page_number, storage_path, size_bytes, width, height)
    values (document, 2, prefix || document::text || '/pages/0002.png', 80, 100, 100);
    raise exception 'Editor could append a page to an approved document';
  exception when insufficient_privilege then null;
  end;
  if has_column_privilege('authenticated','public.campaigns','tenant_id','update')
    or has_column_privilege('authenticated','public.campaigns','media_asset_id','update')
    or has_function_privilege('anon','public.create_document_asset(uuid,uuid,text,text,bigint,jsonb)','execute')
    then raise exception 'Unexpected API privileges'; end if;
end;
$$;
rollback;
