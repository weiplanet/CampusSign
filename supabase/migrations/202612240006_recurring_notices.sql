-- Notices that show only on chosen weekdays and hours, between their start and end.
-- Apply before deploying the matching app version.
begin;

-- All three are null for a notice that shows from its start to its end. Days are
-- 1 for Monday to 7 for Sunday, and times are local to the campaign's timezone.
alter table public.campaigns
  add column repeat_days smallint[],
  add column repeat_from time,
  add column repeat_until time,
  add constraint campaigns_repeat_check check (
    (repeat_days is null and repeat_from is null and repeat_until is null)
    or (repeat_days is not null and repeat_from is not null and repeat_until is not null
      and cardinality(repeat_days) between 1 and 7
      and repeat_days <@ array[1,2,3,4,5,6,7]::smallint[]
      and repeat_from < repeat_until)
  );
grant update (repeat_days, repeat_from, repeat_until) on public.campaigns to authenticated;

-- The one definition of "showing now" for a repeating notice, used by TVs and phones.
-- A timezone the database does not know hides that notice instead of failing the screen.
create function public.campaign_repeats_at(days smallint[], opens time, closes time, zone text, moment timestamptz)
returns boolean language plpgsql stable set search_path = '' as $$
declare
  local_moment timestamp;
begin
  if days is null then return true; end if;
  begin
    local_moment := moment at time zone zone;
  exception when invalid_parameter_value then
    return false;
  end;
  return extract(isodow from local_moment)::smallint = any(days)
    and local_moment::time >= opens and local_moment::time < closes;
end;
$$;
revoke execute on function public.campaign_repeats_at(smallint[], time, time, text, timestamptz) from public, anon, authenticated;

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

create or replace function public.phone_live_items(link_name text)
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
    and campaign.ends_at > now()
    and public.campaign_repeats_at(campaign.repeat_days, campaign.repeat_from, campaign.repeat_until, campaign.timezone, now());
$$;

-- Row level security decides who may change the campaign, as for any other update.
create function public.set_campaign_repeat(target_campaign_id uuid, days smallint[], opens time, closes time)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  zone text;
begin
  update public.campaigns set repeat_days = days, repeat_from = opens, repeat_until = closes
  where id = target_campaign_id returning timezone into zone;
  if not found then raise exception 'Not authorized to schedule this campaign'; end if;
  -- An unknown timezone fails here, so the whole save is undone.
  if days is not null then perform now() at time zone zone; end if;
  return target_campaign_id;
end;
$$;
revoke execute on function public.set_campaign_repeat(uuid, smallint[], time, time) from public, anon;
grant execute on function public.set_campaign_repeat(uuid, smallint[], time, time) to authenticated;

-- Each saves a campaign and its repeat together. The versions without a repeat stay
-- for the app version that is running while this migration is applied.
create function public.create_manual_campaign(
  target_tenant_id uuid,
  campaign_title text,
  campaign_urgency text,
  campaign_timezone text,
  campaign_starts_at timestamptz,
  campaign_ends_at timestamptz,
  display_seconds smallint,
  copy_blocks jsonb,
  target_screen_ids uuid[],
  campaign_repeat_days smallint[], campaign_repeat_from time, campaign_repeat_until time
)
returns uuid language sql security invoker set search_path = '' as $$
  select public.set_campaign_repeat(
    public.create_manual_campaign(target_tenant_id, campaign_title, campaign_urgency, campaign_timezone, campaign_starts_at, campaign_ends_at, display_seconds, copy_blocks, target_screen_ids),
    campaign_repeat_days, campaign_repeat_from, campaign_repeat_until);
$$;
revoke execute on function public.create_manual_campaign(uuid, text, text, text, timestamptz, timestamptz, smallint, jsonb, uuid[], smallint[], time, time) from public, anon;
grant execute on function public.create_manual_campaign(uuid, text, text, text, timestamptz, timestamptz, smallint, jsonb, uuid[], smallint[], time, time) to authenticated;

create function public.save_campaign_draft(
  target_campaign_id uuid,
  campaign_title text,
  campaign_urgency text,
  campaign_timezone text,
  campaign_starts_at timestamptz,
  campaign_ends_at timestamptz,
  display_seconds smallint,
  copy_blocks jsonb,
  target_screen_ids uuid[],
  campaign_repeat_days smallint[], campaign_repeat_from time, campaign_repeat_until time
)
returns uuid language sql security invoker set search_path = '' as $$
  select public.set_campaign_repeat(
    public.save_campaign_draft(target_campaign_id, campaign_title, campaign_urgency, campaign_timezone, campaign_starts_at, campaign_ends_at, display_seconds, copy_blocks, target_screen_ids),
    campaign_repeat_days, campaign_repeat_from, campaign_repeat_until);
$$;
revoke execute on function public.save_campaign_draft(uuid, text, text, text, timestamptz, timestamptz, smallint, jsonb, uuid[], smallint[], time, time) from public, anon;
grant execute on function public.save_campaign_draft(uuid, text, text, text, timestamptz, timestamptz, smallint, jsonb, uuid[], smallint[], time, time) to authenticated;

create function public.approve_and_publish_campaign(
  target_campaign_id uuid,
  campaign_title text,
  campaign_urgency text,
  campaign_timezone text,
  campaign_starts_at timestamptz,
  campaign_ends_at timestamptz,
  display_seconds smallint,
  copy_blocks jsonb,
  target_screen_ids uuid[],
  campaign_repeat_days smallint[], campaign_repeat_from time, campaign_repeat_until time
)
returns uuid language sql security invoker set search_path = '' as $$
  select public.set_campaign_repeat(
    public.approve_and_publish_campaign(target_campaign_id, campaign_title, campaign_urgency, campaign_timezone, campaign_starts_at, campaign_ends_at, display_seconds, copy_blocks, target_screen_ids),
    campaign_repeat_days, campaign_repeat_from, campaign_repeat_until);
$$;
revoke execute on function public.approve_and_publish_campaign(uuid, text, text, text, timestamptz, timestamptz, smallint, jsonb, uuid[], smallint[], time, time) from public, anon;
grant execute on function public.approve_and_publish_campaign(uuid, text, text, text, timestamptz, timestamptz, smallint, jsonb, uuid[], smallint[], time, time) to authenticated;

create function public.create_media_campaign(
  target_tenant_id uuid,
  target_media_asset_id uuid,
  campaign_title text,
  campaign_urgency text,
  campaign_timezone text,
  campaign_starts_at timestamptz,
  campaign_ends_at timestamptz,
  display_seconds smallint,
  target_screen_ids uuid[],
  campaign_repeat_days smallint[], campaign_repeat_from time, campaign_repeat_until time
)
returns uuid language sql security invoker set search_path = '' as $$
  select public.set_campaign_repeat(
    public.create_media_campaign(target_tenant_id, target_media_asset_id, campaign_title, campaign_urgency, campaign_timezone, campaign_starts_at, campaign_ends_at, display_seconds, target_screen_ids),
    campaign_repeat_days, campaign_repeat_from, campaign_repeat_until);
$$;
revoke execute on function public.create_media_campaign(uuid, uuid, text, text, text, timestamptz, timestamptz, smallint, uuid[], smallint[], time, time) from public, anon;
grant execute on function public.create_media_campaign(uuid, uuid, text, text, text, timestamptz, timestamptz, smallint, uuid[], smallint[], time, time) to authenticated;

create function public.update_media_campaign(
  target_campaign_id uuid,
  target_tenant_id uuid,
  target_media_asset_id uuid,
  campaign_title text,
  campaign_urgency text,
  campaign_timezone text,
  campaign_starts_at timestamptz,
  campaign_ends_at timestamptz,
  display_seconds smallint,
  target_screen_ids uuid[],
  campaign_repeat_days smallint[], campaign_repeat_from time, campaign_repeat_until time
)
returns uuid language sql security invoker set search_path = '' as $$
  select public.set_campaign_repeat(
    public.update_media_campaign(target_campaign_id, target_tenant_id, target_media_asset_id, campaign_title, campaign_urgency, campaign_timezone, campaign_starts_at, campaign_ends_at, display_seconds, target_screen_ids),
    campaign_repeat_days, campaign_repeat_from, campaign_repeat_until);
$$;
revoke execute on function public.update_media_campaign(uuid, uuid, uuid, text, text, text, timestamptz, timestamptz, smallint, uuid[], smallint[], time, time) from public, anon;
grant execute on function public.update_media_campaign(uuid, uuid, uuid, text, text, text, timestamptz, timestamptz, smallint, uuid[], smallint[], time, time) to authenticated;

commit;
