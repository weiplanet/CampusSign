-- Tells each TV when a showing notice stops, so a TV that loses its connection can
-- still take it down on time. Until this is applied, TVs use the overall end only.
begin;

-- For a notice that is showing at the given moment.
create function public.campaign_shows_until(ends_at timestamptz, closes time, zone text, moment timestamptz)
returns timestamptz language sql stable set search_path = '' as $$
  select case when closes is null then ends_at
    else least(ends_at, ((moment at time zone zone)::date + closes) at time zone zone) end;
$$;
revoke execute on function public.campaign_shows_until(timestamptz, time, text, timestamptz) from public, anon, authenticated;

create or replace function public.get_playback_config_for_screen(target_screen_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with selected_screen as (
    select screen.* from public.screens screen where screen.id = target_screen_id
  ),
  selected_playlist as (
    select playlist.* from public.playlists playlist where playlist.screen_id = target_screen_id and playlist.is_default
  ),
  active_items as (
    select
      item.id as item_id,
      item.position,
      campaign.*,
      asset.id as asset_id,
      asset.kind as asset_kind,
      asset.mime_type as asset_mime_type,
      asset.storage_path as asset_storage_path,
      asset.title as asset_title,
      max(campaign.priority) over () as winning_priority
    from selected_playlist playlist
    join public.playlist_items item on item.playlist_id = playlist.id
    join public.campaigns campaign on campaign.id = item.campaign_id
    left join public.media_assets asset on asset.id = campaign.media_asset_id
    where campaign.status = 'published'
      and campaign.starts_at <= now()
      and campaign.ends_at > now()
      and public.campaign_repeats_at(campaign.repeat_days, campaign.repeat_from, campaign.repeat_until, campaign.timezone, now())
  ),
  resolved_items as (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', active.item_id,
          'campaignId', active.id,
          'title', active.title,
          'urgency', active.urgency,
          'startsAt', active.starts_at,
          'endsAt', active.ends_at,
          'showsUntil', public.campaign_shows_until(active.ends_at, active.repeat_until, active.timezone, now()),
          'displayDurationSeconds', coalesce(active.media_duration_seconds, active.display_duration_seconds),
          'media', case when active.asset_id is null then null else jsonb_build_object(
            'id', active.asset_id,
            'kind', active.asset_kind,
            'mimeType', active.asset_mime_type,
            'storagePath', active.asset_storage_path,
            'title', active.asset_title,
            'pages', coalesce((
              select jsonb_agg(jsonb_build_object(
                'pageNumber', page.page_number,
                'storagePath', page.storage_path,
                'width', page.width,
                'height', page.height
              ) order by page.page_number)
              from public.media_asset_pages page
              where page.asset_id = active.asset_id
            ), '[]'::jsonb)
          ) end,
          'variants', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', variant.id,
              'languageCode', variant.language_code,
              'languageName', variant.language_name,
              'headline', variant.headline,
              'body', variant.body,
              'displayDurationSeconds', active.display_duration_seconds
            ) order by variant.language_code)
            from public.campaign_variants variant
            where variant.campaign_id = active.id
          ), '[]'::jsonb)
        ) order by active.position
      ) filter (where active.priority = active.winning_priority),
      '[]'::jsonb
    ) as items
    from active_items active
  )
  select jsonb_build_object(
    'screen', jsonb_build_object(
      'id', screen.id,
      'name', screen.name,
      'campus', screen.campus,
      'location', screen.location,
      'orientation', screen.orientation
    ),
    'configVersion', playlist.updated_at,
    'playlist', case when playlist.id is null then null else jsonb_build_object(
      'id', playlist.id,
      'name', playlist.name,
      'items', resolved.items
    ) end
  )
  from selected_screen screen
  left join selected_playlist playlist on true
  left join resolved_items resolved on true;
$$;

commit;
