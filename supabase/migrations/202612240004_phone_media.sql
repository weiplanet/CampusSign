-- Images, PDFs and videos on student phone pages. Apply before deploying the app
-- version that lets staff choose phones for media.
begin;

-- One definition of "live on this page", so a file can be opened exactly as long as
-- its notice is listed. The key stands in for record ids in public addresses.
create function public.phone_live_items(link_name text)
returns table (campaign_id uuid, item_position bigint, media_key text)
language sql stable security definer set search_path = '' as $$
  select campaign.id, item.position,
    case when campaign.media_asset_id is not null then
      left(encode(sha256(convert_to(campaign.id::text || ':' || campaign.media_asset_id::text, 'UTF8')), 'hex'), 32)
    end
  from public.screens screen
  join public.playlists playlist on playlist.screen_id = screen.id and playlist.is_default
  join public.playlist_items item on item.playlist_id = playlist.id
  join public.campaigns campaign on campaign.id = item.campaign_id
  where screen.phone_slug = link_name
    and campaign.status = 'published'
    and campaign.starts_at <= now()
    and campaign.ends_at > now();
$$;
revoke execute on function public.phone_live_items(text) from public, anon, authenticated;

-- Everything returned here is public. Leave out ids, storage paths, other screens and
-- staff. A campaign title is public only for media, where it is the notice's heading.
create or replace function public.phone_notices(link_name text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'school', screen.campus,
    'logo', tenant.logo,
    'defaultLanguageCode', tenant.default_language_code,
    'notices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'urgency', campaign.urgency,
        'variants', copy.variants,
        'media', case when asset.id is null then null else jsonb_build_object(
          'key', live.media_key,
          'title', campaign.title,
          'kind', asset.kind,
          'pages', coalesce((
            select jsonb_agg(jsonb_build_object(
              'page', page.page_number, 'width', page.width, 'height', page.height
            ) order by page.page_number)
            from public.media_asset_pages page where page.asset_id = asset.id
          ), '[]'::jsonb)
        ) end
      ) order by campaign.priority desc, live.item_position)
      from public.phone_live_items(link_name) live
      join public.campaigns campaign on campaign.id = live.campaign_id
      left join public.media_assets asset on asset.id = campaign.media_asset_id
      cross join lateral (
        select coalesce(jsonb_agg(jsonb_build_object(
          'languageCode', variant.language_code, 'headline', variant.headline, 'body', variant.body
        ) order by variant.language_code), '[]'::jsonb) as variants
        from public.campaign_variants variant where variant.campaign_id = campaign.id
      ) copy
      where asset.id is not null or copy.variants <> '[]'::jsonb
    ), '[]'::jsonb)
  )
  from public.screens screen
  join public.tenants tenant on tenant.id = screen.tenant_id
  where screen.phone_slug = link_name;
$$;

-- Where a listed file is stored. For the server only, which then streams the file.
create function public.phone_media_file(link_name text, requested_key text, requested_page integer default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'tenantId', asset.tenant_id,
    'storagePath', coalesce(page.storage_path, asset.storage_path),
    'mimeType', case when page.id is null then asset.mime_type else 'image/png' end)
  from public.phone_live_items(link_name) live
  join public.campaigns campaign on campaign.id = live.campaign_id
  join public.media_assets asset on asset.id = campaign.media_asset_id
  left join public.media_asset_pages page
    on asset.kind = 'document' and page.asset_id = asset.id and page.page_number = requested_page
  where live.media_key = requested_key
    -- A PDF is shown as page images, so its original file is never handed out.
    and (asset.kind = 'document') = (page.id is not null)
  limit 1;
$$;
revoke execute on function public.phone_media_file(text,text,integer) from public, anon, authenticated;
grant execute on function public.phone_media_file(text,text,integer) to service_role;

commit;
