-- "Student phones" screens: a screen with a public page instead of a TV. Publishing,
-- targeting, taking down and removal work as they do for any other screen.
begin;

-- Null for a TV. Set once when the screen is added, so shared links and printed QR
-- codes keep working. There is deliberately no update grant.
alter table public.screens add column phone_slug text unique
  check (phone_slug ~ '^[a-z0-9]([a-z0-9-]{1,38})[a-z0-9]$');
grant insert (phone_slug) on public.screens to authenticated;

-- Everything returned here is public. Leave out ids, internal titles, other screens and staff.
create function public.phone_notices(link_name text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'school', screen.campus,
    'logo', tenant.logo,
    'defaultLanguageCode', tenant.default_language_code,
    'notices', coalesce((
      select jsonb_agg(jsonb_build_object('urgency', campaign.urgency, 'variants', copy.variants)
        order by campaign.priority desc, item.position)
      from public.playlists playlist
      join public.playlist_items item on item.playlist_id = playlist.id
      join public.campaigns campaign on campaign.id = item.campaign_id
      cross join lateral (
        select jsonb_agg(jsonb_build_object(
          'languageCode', variant.language_code, 'headline', variant.headline, 'body', variant.body
        ) order by variant.language_code) as variants
        from public.campaign_variants variant where variant.campaign_id = campaign.id
      ) copy
      where playlist.screen_id = screen.id
        and playlist.is_default
        and campaign.status = 'published'
        and campaign.media_asset_id is null
        and campaign.starts_at <= now()
        and campaign.ends_at > now()
        and copy.variants is not null
    ), '[]'::jsonb)
  )
  from public.screens screen
  join public.tenants tenant on tenant.id = screen.tenant_id
  where screen.phone_slug = link_name;
$$;
revoke execute on function public.phone_notices(text) from public;
grant execute on function public.phone_notices(text) to anon, authenticated;

commit;
