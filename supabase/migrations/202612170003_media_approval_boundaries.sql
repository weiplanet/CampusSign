-- Keep an approved campaign bound to the same workspace and uploaded files.
-- These grants also apply to direct PostgREST calls outside Studio.
begin;

revoke update on public.media_assets, public.campaigns, public.playlists,
  public.tenant_memberships from public, anon, authenticated;
grant update (role) on public.tenant_memberships to authenticated;
grant update (name) on public.playlists to authenticated;
grant update (title, urgency, timezone, display_duration_seconds, media_duration_seconds,
  status, priority, starts_at, ends_at, approved_by, approved_at, published_at, updated_at)
  on public.campaigns to authenticated;

-- The scheduling RPC already checks this. Enforce it for direct inserts, too.
create policy "campaign media belongs to the same workspace"
on public.campaigns as restrictive for insert to authenticated
with check (
  media_asset_id is null or exists (
    select 1 from public.media_assets asset
    where asset.id = campaigns.media_asset_id and asset.tenant_id = campaigns.tenant_id
  )
);

-- The existing upload function checks auth.uid()'s tenant role and validates
-- every page path. It inserts a *new* parent before writing any of its pages.
-- Only this atomic upload may add pages; never append to an existing PDF.
revoke insert, update, delete on public.media_asset_pages from public, anon, authenticated;
revoke execute on function public.create_document_asset(uuid, uuid, text, text, bigint, jsonb)
  from public, anon;
alter function public.create_document_asset(uuid, uuid, text, text, bigint, jsonb) security definer;
grant execute on function public.create_document_asset(uuid, uuid, text, text, bigint, jsonb)
  to authenticated;

-- Internal helpers run from triggers, not from public API requests.
revoke execute on function public.ensure_default_playlist(uuid) from anon, authenticated;
revoke truncate, references, trigger on public.tenants, public.tenant_memberships,
  public.screens, public.campaigns, public.campaign_variants, public.campaign_targets,
  public.playlists, public.playlist_items, public.media_assets, public.media_asset_pages
  from public, anon, authenticated;

commit;
