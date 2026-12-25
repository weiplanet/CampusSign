-- Standby notices: shown only while a screen has nothing else to show. Apply before
-- deploying the app version that offers the Standby priority.
begin;

alter table public.campaigns drop constraint campaigns_urgency_check;
alter table public.campaigns add constraint campaigns_urgency_check
  check (urgency in ('standby', 'normal', 'important', 'emergency'));
alter table public.campaigns drop constraint campaigns_priority_check;
alter table public.campaigns add constraint campaigns_priority_check check (priority between -1 and 100);
alter table public.notice_templates drop constraint notice_templates_urgency_check;
alter table public.notice_templates add constraint notice_templates_urgency_check
  check (urgency in ('standby', 'normal', 'important', 'emergency'));

-- The five functions that save a campaign share these two lines. Only they change, so
-- the functions are updated in place. Players already pick the highest priority.
do $$
declare
  old_check constant text := $q$campaign_urgency not in ('normal', 'important', 'emergency')$q$;
  old_rank constant text := $q$when 'important' then 50 else 0 end$q$;
  saver record;
  updated integer := 0;
begin
  for saver in
    select pg_get_functiondef(oid) as definition from pg_proc
    where pronamespace = 'public'::regnamespace and prokind = 'f'
      and position(old_check in prosrc) > 0 and position(old_rank in prosrc) > 0
  loop
    execute replace(replace(saver.definition,
      old_check, $q$campaign_urgency not in ('standby', 'normal', 'important', 'emergency')$q$),
      old_rank, $q$when 'important' then 50 when 'standby' then -1 else 0 end$q$);
    updated := updated + 1;
  end loop;
  if updated <> 5 then raise exception 'Expected to update 5 campaign functions, found %', updated; end if;
end;
$$;

-- Phones list every live notice, so standby ones are left out while there is another.
-- Their files close with them.
create or replace function public.phone_live_items(link_name text)
returns table (campaign_id uuid, item_position bigint, media_key text)
language sql stable security definer set search_path = '' as $$
  with live as (
    select campaign.id, campaign.media_asset_id, campaign.urgency, item.position,
      bool_or(campaign.urgency <> 'standby') over () as has_notices
    from public.screens screen
    join public.playlists playlist on playlist.screen_id = screen.id and playlist.is_default
    join public.playlist_items item on item.playlist_id = playlist.id
    join public.campaigns campaign on campaign.id = item.campaign_id
    where screen.phone_slug = link_name
      and campaign.status = 'published'
      and campaign.starts_at <= now()
      and campaign.ends_at > now()
      and public.campaign_repeats_at(campaign.repeat_days, campaign.repeat_from, campaign.repeat_until, campaign.timezone, now())
  )
  select live.id, live.position,
    case when live.media_asset_id is not null then
      left(encode(sha256(convert_to(live.id::text || ':' || live.media_asset_id::text, 'UTF8')), 'hex'), 32)
    end
  from live
  where live.urgency <> 'standby' or not live.has_notices;
$$;

commit;
