-- CampusSign baseline schema.
-- This single migration is the whole database: extensions, enums, tables,
-- indexes, functions, triggers, row level security, grants, and Storage.
-- It replaces the 15-file migration chain that preceded it; a database created
-- from that chain must be reset rather than upgraded in place.

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.app_role as enum ('owner', 'admin', 'editor', 'viewer');
create type public.campaign_status as enum ('draft', 'approved', 'published', 'expired');
create type public.screen_orientation as enum ('landscape', 'portrait');
create type public.media_asset_kind as enum ('image', 'video', 'document');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  timezone text not null default 'America/Vancouver',
  created_at timestamptz not null default now(),
  default_language_code text not null default 'en'
    check (char_length(default_language_code) between 2 and 16)
);

create table public.tenant_memberships (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null default 'viewer',
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);

create table public.screens (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  campus text not null check (char_length(campus) between 2 and 100),
  location text not null default '',
  tags text[] not null default '{}',
  orientation public.screen_orientation not null default 'landscape',
  -- IANA zone of the place the screen hangs in. Null means "use the tenant's".
  timezone text check (timezone is null or char_length(timezone) between 3 and 60),
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  kind public.media_asset_kind not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'video/mp4', 'application/pdf')),
  storage_path text not null unique,
  size_bytes bigint not null check (size_bytes > 0),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  check (storage_path like tenant_id::text || '/%'),
  constraint media_assets_kind_content_check check (
    (kind = 'image' and mime_type in ('image/jpeg', 'image/png') and size_bytes <= 26214400)
    or (kind = 'video' and mime_type = 'video/mp4' and size_bytes <= 262144000)
    or (kind = 'document' and mime_type = 'application/pdf' and size_bytes <= 52428800)
  )
);

create table public.media_asset_pages (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.media_assets(id) on delete cascade,
  page_number smallint not null check (page_number between 1 and 30),
  storage_path text not null unique,
  size_bytes bigint not null check (size_bytes between 1 and 26214400),
  width integer not null check (width between 1 and 4096),
  height integer not null check (height between 1 and 4096),
  created_at timestamptz not null default now(),
  unique (asset_id, page_number)
);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  status public.campaign_status not null default 'draft',
  priority smallint not null default 0 check (priority between 0 and 100),
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid not null references auth.users(id),
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  media_asset_id uuid references public.media_assets(id) on delete restrict,
  media_duration_seconds smallint check (media_duration_seconds between 5 and 3600),
  title text not null,
  urgency text not null default 'normal',
  timezone text not null,
  display_duration_seconds smallint not null default 12,
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  constraint campaigns_title_check check (char_length(title) between 1 and 100),
  constraint campaigns_urgency_check check (urgency in ('normal', 'important', 'emergency')),
  constraint campaigns_timezone_check check (char_length(timezone) between 1 and 80),
  constraint campaigns_display_duration_seconds_check check (display_duration_seconds between 5 and 60)
);

create table public.campaign_variants (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  language_code text not null check (char_length(language_code) between 2 and 16),
  language_name text not null check (char_length(language_name) between 2 and 60),
  headline text not null check (char_length(headline) between 1 and 100),
  body text not null check (char_length(body) between 1 and 300),
  unique (campaign_id, language_code)
);

create table public.campaign_targets (
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  screen_id uuid not null references public.screens(id) on delete cascade,
  primary key (campaign_id, screen_id)
);

create table public.playlists (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  screen_id uuid references public.screens(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not is_default or screen_id is not null)
);

create table public.playlist_items (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  position bigint generated by default as identity,
  created_at timestamptz not null default now(),
  unique (playlist_id, campaign_id),
  unique (playlist_id, position)
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index memberships_by_user on public.tenant_memberships(user_id, tenant_id);
create index screens_by_tenant on public.screens(tenant_id, campus);
create index media_assets_by_tenant_created on public.media_assets(tenant_id, created_at desc);
create index media_asset_pages_by_asset on public.media_asset_pages(asset_id, page_number);
create index campaigns_by_tenant_status on public.campaigns(tenant_id, status, starts_at, ends_at);
create index campaigns_by_media_asset on public.campaigns(media_asset_id) where media_asset_id is not null;
create index campaign_targets_by_screen on public.campaign_targets(screen_id, campaign_id);

create unique index playlists_one_default_per_screen
on public.playlists(screen_id)
where is_default;

create index playlists_by_tenant on public.playlists(tenant_id, updated_at desc);
create index playlist_items_by_campaign on public.playlist_items(campaign_id, playlist_id);

-- ---------------------------------------------------------------------------
-- Functions: tenant authorization helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_tenant_member(target_tenant_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tenant_memberships
    where tenant_id = target_tenant_id and user_id = auth.uid()
  );
$$;

create or replace function public.has_tenant_role(target_tenant_id uuid, allowed_roles public.app_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tenant_memberships
    where tenant_id = target_tenant_id
      and user_id = auth.uid()
      and role = any(allowed_roles)
  );
$$;

-- ---------------------------------------------------------------------------
-- Functions: playlist maintenance
-- ---------------------------------------------------------------------------

create or replace function public.ensure_default_playlist(target_screen_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_tenant_id uuid;
  target_screen_name text;
  playlist_id uuid;
begin
  select tenant_id, name into target_tenant_id, target_screen_name
  from public.screens
  where id = target_screen_id;

  if target_tenant_id is null then
    raise exception 'Screen not found';
  end if;

  insert into public.playlists (tenant_id, screen_id, name, is_default)
  values (target_tenant_id, target_screen_id, target_screen_name || ' default', true)
  on conflict (screen_id) where is_default
  do update set name = excluded.name
  returning id into playlist_id;

  return playlist_id;
end;
$$;

create or replace function public.create_screen_default_playlist()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.ensure_default_playlist(new.id);
  return new;
end;
$$;

create or replace function public.sync_campaign_target_playlist_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  default_playlist_id uuid;
begin
  if tg_op = 'DELETE' then
    delete from public.playlist_items item
    using public.playlists playlist
    where item.playlist_id = playlist.id
      and playlist.screen_id = old.screen_id
      and playlist.is_default
      and item.campaign_id = old.campaign_id;
    return old;
  end if;

  default_playlist_id := public.ensure_default_playlist(new.screen_id);
  insert into public.playlist_items (playlist_id, campaign_id)
  values (default_playlist_id, new.campaign_id)
  on conflict (playlist_id, campaign_id) do nothing;
  return new;
end;
$$;

create or replace function public.touch_playlist_from_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.playlists set updated_at = now() where id = old.playlist_id;
    return old;
  end if;
  update public.playlists set updated_at = now() where id = new.playlist_id;
  return new;
end;
$$;

create or replace function public.touch_playlists_from_campaign()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.playlists playlist
  set updated_at = now()
  where exists (
    select 1 from public.playlist_items item
    where item.playlist_id = playlist.id and item.campaign_id = new.id
  );
  return new;
end;
$$;

create or replace function public.reorder_playlist_items(
  target_playlist_id uuid,
  ordered_item_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_tenant_id uuid;
  ordered_item_id uuid;
  item_position bigint := 1;
  existing_item_count bigint;
begin
  select tenant_id into target_tenant_id
  from public.playlists
  where id = target_playlist_id;

  if target_tenant_id is null then
    raise exception 'Playlist not found';
  end if;

  if not public.has_tenant_role(target_tenant_id, array['owner','admin','editor']::public.app_role[]) then
    raise exception 'Not authorized to reorder this playlist';
  end if;

  perform 1
  from public.playlist_items
  where playlist_id = target_playlist_id
  for update;

  select count(*) into existing_item_count
  from public.playlist_items
  where playlist_id = target_playlist_id;

  if ordered_item_ids is null
    or cardinality(ordered_item_ids) <> existing_item_count
    or (select count(distinct requested.item_id) from unnest(ordered_item_ids) as requested(item_id)) <> existing_item_count
    or exists (
      select 1 from unnest(ordered_item_ids) as requested(item_id)
      where not exists (
        select 1 from public.playlist_items item
        where item.playlist_id = target_playlist_id and item.id = requested.item_id
      )
    ) then
    raise exception 'Playlist order must contain every item exactly once';
  end if;

  update public.playlist_items
  set position = -position
  where playlist_id = target_playlist_id;

  foreach ordered_item_id in array ordered_item_ids loop
    update public.playlist_items
    set position = item_position
    where playlist_id = target_playlist_id and id = ordered_item_id;
    item_position := item_position + 1;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Functions: media library
-- ---------------------------------------------------------------------------

create or replace function public.is_active_campaign_media(target_storage_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.media_assets asset
    join public.campaigns campaign on campaign.media_asset_id = asset.id
    left join public.media_asset_pages page on page.asset_id = asset.id
    where (asset.storage_path = target_storage_path or page.storage_path = target_storage_path)
      and campaign.status = 'published'
      and campaign.starts_at <= now()
      and campaign.ends_at > now()
  );
$$;

create or replace function public.create_document_asset(
  target_asset_id uuid,
  target_tenant_id uuid,
  asset_title text,
  document_path text,
  document_size bigint,
  document_pages jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  page jsonb;
  page_count integer;
begin
  if not public.has_tenant_role(target_tenant_id, array['owner','admin','editor']::public.app_role[]) then
    raise exception 'Tenant role cannot upload documents';
  end if;

  page_count := jsonb_array_length(document_pages);
  if target_asset_id is null
    or asset_title is null or char_length(asset_title) not between 1 and 120
    or document_path <> target_tenant_id::text || '/' || target_asset_id::text || '/source.pdf'
    or document_size not between 1 and 52428800
    or page_count not between 1 and 30 then
    raise exception 'Document asset fields are invalid';
  end if;

  if (select count(distinct (value->>'pageNumber')::integer) from jsonb_array_elements(document_pages)) <> page_count
    or (select min((value->>'pageNumber')::integer) from jsonb_array_elements(document_pages)) <> 1
    or (select max((value->>'pageNumber')::integer) from jsonb_array_elements(document_pages)) <> page_count then
    raise exception 'Document pages must be sequential';
  end if;

  insert into public.media_assets (id, tenant_id, title, kind, mime_type, storage_path, size_bytes)
  values (target_asset_id, target_tenant_id, asset_title, 'document', 'application/pdf', document_path, document_size);

  for page in select value from jsonb_array_elements(document_pages) loop
    if page->>'storagePath' <> target_tenant_id::text || '/' || target_asset_id::text || '/pages/' || lpad((page->>'pageNumber')::text, 4, '0') || '.png'
      or (page->>'sizeBytes')::bigint not between 1 and 26214400
      or (page->>'width')::integer not between 1 and 4096
      or (page->>'height')::integer not between 1 and 4096 then
      raise exception 'Document page fields are invalid';
    end if;

    insert into public.media_asset_pages (asset_id, page_number, storage_path, size_bytes, width, height)
    values (target_asset_id, (page->>'pageNumber')::smallint, page->>'storagePath', (page->>'sizeBytes')::bigint, (page->>'width')::integer, (page->>'height')::integer);
  end loop;

  return target_asset_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Functions: campaign authoring
-- ---------------------------------------------------------------------------

create or replace function public.create_manual_campaign(
  target_tenant_id uuid,
  campaign_title text,
  campaign_urgency text,
  campaign_timezone text,
  campaign_starts_at timestamptz,
  campaign_ends_at timestamptz,
  display_seconds smallint,
  copy_blocks jsonb,
  target_screen_ids uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_campaign_id uuid;
  copy_block jsonb;
  target_screen_id uuid;
begin
  if not public.has_tenant_role(target_tenant_id, array['owner','admin','editor']::public.app_role[]) then
    raise exception 'Not authorized to create campaigns';
  end if;

  if campaign_title is null or char_length(campaign_title) not between 1 and 100
    or campaign_urgency is null or campaign_urgency not in ('normal', 'important', 'emergency')
    or campaign_timezone is null or char_length(campaign_timezone) not between 1 and 80
    or (campaign_starts_at is not null and campaign_ends_at is not null and campaign_ends_at <= campaign_starts_at)
    or display_seconds is null or display_seconds not between 5 and 60 then
    raise exception 'Campaign fields are invalid';
  end if;

  if jsonb_typeof(copy_blocks) <> 'array' or jsonb_array_length(copy_blocks) = 0 then
    raise exception 'A campaign requires at least one copy block';
  end if;

  if exists (
    select 1 from jsonb_array_elements(copy_blocks) as block(value)
    where coalesce(block.value->>'languageCode', '') = ''
      or coalesce(block.value->>'languageName', '') = ''
      or coalesce(block.value->>'headline', '') = ''
      or coalesce(block.value->>'body', '') = ''
  ) then
    raise exception 'Every campaign copy block needs a language, headline and body';
  end if;

  foreach target_screen_id in array coalesce(target_screen_ids, '{}'::uuid[]) loop
    if not exists (
      select 1 from public.screens
      where id = target_screen_id and tenant_id = target_tenant_id
    ) then
      raise exception 'Screen does not belong to tenant';
    end if;
  end loop;

  insert into public.campaigns (
    tenant_id, title, urgency, timezone, display_duration_seconds,
    status, priority, starts_at, ends_at, created_by
  ) values (
    target_tenant_id,
    campaign_title,
    campaign_urgency,
    campaign_timezone,
    display_seconds,
    'draft',
    case campaign_urgency when 'emergency' then 100 when 'important' then 50 else 0 end,
    campaign_starts_at,
    campaign_ends_at,
    auth.uid()
  ) returning id into new_campaign_id;

  for copy_block in select value from jsonb_array_elements(copy_blocks) loop
    insert into public.campaign_variants (
      campaign_id, language_code, language_name, headline, body
    ) values (
      new_campaign_id,
      copy_block->>'languageCode',
      copy_block->>'languageName',
      copy_block->>'headline',
      copy_block->>'body'
    );
  end loop;

  foreach target_screen_id in array coalesce(target_screen_ids, '{}'::uuid[]) loop
    insert into public.campaign_targets (campaign_id, screen_id)
    values (new_campaign_id, target_screen_id);
  end loop;

  return new_campaign_id;
end;
$$;

create or replace function public.save_campaign_draft(
  target_campaign_id uuid,
  campaign_title text,
  campaign_urgency text,
  campaign_timezone text,
  campaign_starts_at timestamptz,
  campaign_ends_at timestamptz,
  display_seconds smallint,
  copy_blocks jsonb,
  target_screen_ids uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  campaign_tenant_id uuid;
  campaign_current_status public.campaign_status;
  copy_block jsonb;
  target_screen_id uuid;
begin
  select tenant_id, status into campaign_tenant_id, campaign_current_status
  from public.campaigns
  where id = target_campaign_id;

  if campaign_tenant_id is null then
    raise exception 'Campaign not found';
  end if;

  if campaign_current_status <> 'draft' then
    raise exception 'Only draft campaigns can be saved without publishing';
  end if;

  if not public.has_tenant_role(campaign_tenant_id, array['owner','admin','editor']::public.app_role[]) then
    raise exception 'User is not authorized to edit campaign drafts';
  end if;

  if campaign_title is null or char_length(campaign_title) not between 1 and 100
    or campaign_urgency is null or campaign_urgency not in ('normal', 'important', 'emergency')
    or campaign_timezone is null or char_length(campaign_timezone) not between 1 and 80
    or (campaign_starts_at is not null and campaign_ends_at is not null and campaign_ends_at <= campaign_starts_at)
    or display_seconds is null or display_seconds not between 5 and 60 then
    raise exception 'Campaign fields are invalid';
  end if;

  if jsonb_typeof(copy_blocks) <> 'array' or jsonb_array_length(copy_blocks) = 0 then
    raise exception 'A campaign draft requires at least one copy block';
  end if;

  if exists (
    select 1 from jsonb_array_elements(copy_blocks) as block(value)
    where coalesce(block.value->>'languageCode', '') = ''
      or coalesce(block.value->>'languageName', '') = ''
      or coalesce(block.value->>'headline', '') = ''
      or coalesce(block.value->>'body', '') = ''
  ) then
    raise exception 'Every campaign copy block needs a language, headline and body';
  end if;

  foreach target_screen_id in array coalesce(target_screen_ids, '{}'::uuid[]) loop
    if not exists (
      select 1 from public.screens
      where id = target_screen_id and tenant_id = campaign_tenant_id
    ) then
      raise exception 'Screen does not belong to tenant';
    end if;
  end loop;

  delete from public.campaign_targets where campaign_id = target_campaign_id;
  delete from public.campaign_variants where campaign_id = target_campaign_id;

  for copy_block in select value from jsonb_array_elements(copy_blocks) loop
    insert into public.campaign_variants (
      campaign_id, language_code, language_name, headline, body
    ) values (
      target_campaign_id,
      copy_block->>'languageCode',
      copy_block->>'languageName',
      copy_block->>'headline',
      copy_block->>'body'
    );
  end loop;

  foreach target_screen_id in array coalesce(target_screen_ids, '{}'::uuid[]) loop
    insert into public.campaign_targets (campaign_id, screen_id)
    values (target_campaign_id, target_screen_id);
  end loop;

  update public.campaigns
  set
    status = 'draft',
    title = campaign_title,
    urgency = campaign_urgency,
    timezone = campaign_timezone,
    display_duration_seconds = display_seconds,
    priority = case campaign_urgency when 'emergency' then 100 when 'important' then 50 else 0 end,
    starts_at = campaign_starts_at,
    ends_at = campaign_ends_at,
    updated_at = now()
  where id = target_campaign_id;

  return target_campaign_id;
end;
$$;

create or replace function public.approve_and_publish_campaign(
  target_campaign_id uuid,
  campaign_title text,
  campaign_urgency text,
  campaign_timezone text,
  campaign_starts_at timestamptz,
  campaign_ends_at timestamptz,
  display_seconds smallint,
  copy_blocks jsonb,
  target_screen_ids uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  campaign_tenant_id uuid;
  copy_block jsonb;
  target_screen_id uuid;
begin
  select tenant_id into campaign_tenant_id
  from public.campaigns
  where id = target_campaign_id;

  if campaign_tenant_id is null then
    raise exception 'Campaign not found';
  end if;

  if not public.has_tenant_role(campaign_tenant_id, array['owner','admin']::public.app_role[]) then
    raise exception 'Only tenant owners and admins can publish campaigns';
  end if;

  if campaign_title is null or char_length(campaign_title) not between 1 and 100
    or campaign_urgency is null or campaign_urgency not in ('normal', 'important', 'emergency')
    or campaign_timezone is null or char_length(campaign_timezone) not between 1 and 80
    or display_seconds is null or display_seconds not between 5 and 60 then
    raise exception 'Campaign fields are invalid';
  end if;

  if jsonb_typeof(copy_blocks) <> 'array'
    or jsonb_array_length(copy_blocks) = 0
    or target_screen_ids is null
    or cardinality(target_screen_ids) = 0 then
    raise exception 'A published campaign requires copy blocks and target screens';
  end if;

  if exists (
    select 1 from jsonb_array_elements(copy_blocks) as block(value)
    where coalesce(block.value->>'languageCode', '') = ''
      or coalesce(block.value->>'languageName', '') = ''
      or coalesce(block.value->>'headline', '') = ''
      or coalesce(block.value->>'body', '') = ''
  ) then
    raise exception 'Every campaign copy block needs a language, headline and body';
  end if;

  if campaign_starts_at is null or campaign_ends_at is null or campaign_ends_at <= campaign_starts_at then
    raise exception 'A published campaign requires a valid time window';
  end if;

  foreach target_screen_id in array target_screen_ids loop
    if not exists (
      select 1 from public.screens
      where id = target_screen_id and tenant_id = campaign_tenant_id
    ) then
      raise exception 'Screen does not belong to tenant';
    end if;
  end loop;

  delete from public.campaign_targets where campaign_id = target_campaign_id;
  delete from public.campaign_variants where campaign_id = target_campaign_id;

  for copy_block in select value from jsonb_array_elements(copy_blocks) loop
    insert into public.campaign_variants (
      campaign_id, language_code, language_name, headline, body
    ) values (
      target_campaign_id,
      copy_block->>'languageCode',
      copy_block->>'languageName',
      copy_block->>'headline',
      copy_block->>'body'
    );
  end loop;

  foreach target_screen_id in array target_screen_ids loop
    insert into public.campaign_targets (campaign_id, screen_id)
    values (target_campaign_id, target_screen_id);
  end loop;

  update public.campaigns
  set
    status = 'published',
    title = campaign_title,
    urgency = campaign_urgency,
    timezone = campaign_timezone,
    display_duration_seconds = display_seconds,
    priority = case campaign_urgency when 'emergency' then 100 when 'important' then 50 else 0 end,
    starts_at = campaign_starts_at,
    ends_at = campaign_ends_at,
    approved_by = auth.uid(),
    approved_at = now(),
    published_at = now(),
    updated_at = now()
  where id = target_campaign_id;

  return target_campaign_id;
end;
$$;

create or replace function public.create_media_campaign(
  target_tenant_id uuid,
  target_media_asset_id uuid,
  campaign_title text,
  campaign_urgency text,
  campaign_timezone text,
  campaign_starts_at timestamptz,
  campaign_ends_at timestamptz,
  display_seconds smallint,
  target_screen_ids uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_campaign_id uuid;
  target_screen_id uuid;
begin
  if not public.has_tenant_role(target_tenant_id, array['owner','admin']::public.app_role[]) then
    raise exception 'Only tenant owners and admins can schedule media campaigns';
  end if;

  if campaign_title is null or char_length(campaign_title) not between 1 and 100
    or campaign_urgency is null or campaign_urgency not in ('normal', 'important', 'emergency')
    or campaign_timezone is null or char_length(campaign_timezone) not between 1 and 80
    or campaign_starts_at is null
    or campaign_ends_at is null
    or campaign_ends_at <= campaign_starts_at
    or display_seconds is null or display_seconds not between 5 and 3600
    or target_screen_ids is null
    or cardinality(target_screen_ids) = 0 then
    raise exception 'Media campaign fields are invalid';
  end if;

  if not exists (
    select 1 from public.media_assets
    where id = target_media_asset_id and tenant_id = target_tenant_id
  ) then
    raise exception 'Media asset does not belong to tenant';
  end if;

  foreach target_screen_id in array target_screen_ids loop
    if not exists (
      select 1 from public.screens
      where id = target_screen_id and tenant_id = target_tenant_id
    ) then
      raise exception 'Screen does not belong to tenant';
    end if;
  end loop;

  insert into public.campaigns (
    tenant_id,
    title,
    urgency,
    timezone,
    display_duration_seconds,
    status,
    priority,
    starts_at,
    ends_at,
    created_by,
    approved_by,
    approved_at,
    published_at,
    media_asset_id,
    media_duration_seconds
  ) values (
    target_tenant_id,
    campaign_title,
    campaign_urgency,
    campaign_timezone,
    least(60, greatest(5, display_seconds)),
    'published',
    case campaign_urgency when 'emergency' then 100 when 'important' then 50 else 0 end,
    campaign_starts_at,
    campaign_ends_at,
    auth.uid(),
    auth.uid(),
    now(),
    now(),
    target_media_asset_id,
    display_seconds
  ) returning id into new_campaign_id;

  foreach target_screen_id in array target_screen_ids loop
    insert into public.campaign_targets (campaign_id, screen_id)
    values (new_campaign_id, target_screen_id);
  end loop;

  return new_campaign_id;
end;
$$;

create or replace function public.update_media_campaign(
  target_campaign_id uuid,
  target_tenant_id uuid,
  target_media_asset_id uuid,
  campaign_title text,
  campaign_urgency text,
  campaign_timezone text,
  campaign_starts_at timestamptz,
  campaign_ends_at timestamptz,
  display_seconds smallint,
  target_screen_ids uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_screen_id uuid;
begin
  if not public.has_tenant_role(target_tenant_id, array['owner','admin']::public.app_role[]) then
    raise exception 'Only tenant owners and admins can update media campaigns';
  end if;

  if campaign_title is null or char_length(campaign_title) not between 1 and 100
    or campaign_urgency is null or campaign_urgency not in ('normal', 'important', 'emergency')
    or campaign_timezone is null or char_length(campaign_timezone) not between 1 and 80
    or campaign_starts_at is null
    or campaign_ends_at is null
    or campaign_ends_at <= campaign_starts_at
    or display_seconds is null or display_seconds not between 5 and 3600
    or target_screen_ids is null
    or cardinality(target_screen_ids) = 0 then
    raise exception 'Media campaign fields are invalid';
  end if;

  if not exists (
    select 1 from public.campaigns
    where id = target_campaign_id
      and tenant_id = target_tenant_id
      and media_asset_id = target_media_asset_id
  ) then
    raise exception 'Media campaign does not belong to tenant';
  end if;

  foreach target_screen_id in array target_screen_ids loop
    if not exists (
      select 1 from public.screens
      where id = target_screen_id and tenant_id = target_tenant_id
    ) then
      raise exception 'Screen does not belong to tenant';
    end if;
  end loop;

  update public.campaigns
  set title = campaign_title,
    urgency = campaign_urgency,
    timezone = campaign_timezone,
    display_duration_seconds = least(60, greatest(5, display_seconds)),
    status = 'published',
    priority = case campaign_urgency when 'emergency' then 100 when 'important' then 50 else 0 end,
    starts_at = campaign_starts_at,
    ends_at = campaign_ends_at,
    approved_by = auth.uid(),
    approved_at = now(),
    published_at = now(),
    media_duration_seconds = display_seconds,
    updated_at = now()
  where id = target_campaign_id;

  delete from public.campaign_targets where campaign_id = target_campaign_id;

  foreach target_screen_id in array target_screen_ids loop
    insert into public.campaign_targets (campaign_id, screen_id)
    values (target_campaign_id, target_screen_id);
  end loop;

  return target_campaign_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Functions: screen player payloads
-- ---------------------------------------------------------------------------

-- Players are unauthenticated, so the heartbeat runs as a definer function that
-- can only stamp last_seen_at. It records that a player polled for this screen.
create or replace function public.record_screen_heartbeat(target_screen_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.screens set last_seen_at = now() where id = target_screen_id;
$$;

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

create or replace function public.get_active_campaign_for_screen(target_screen_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'screen', jsonb_build_object(
      'id', s.id,
      'name', s.name,
      'campus', s.campus,
      'location', s.location,
      'orientation', s.orientation
    ),
    'campaign', case when c.id is null then null else jsonb_build_object(
      'id', c.id,
      'title', c.title,
      'urgency', c.urgency,
      'startsAt', c.starts_at,
      'endsAt', c.ends_at,
      'displayDurationSeconds', coalesce(c.media_duration_seconds, c.display_duration_seconds),
      'media', case when a.id is null then null else jsonb_build_object(
        'id', a.id,
        'kind', a.kind,
        'mimeType', a.mime_type,
        'storagePath', a.storage_path,
        'title', a.title
      ) end,
      'variants', coalesce((
        select jsonb_agg(jsonb_build_object(
          'languageCode', v.language_code,
          'languageName', v.language_name,
          'headline', v.headline,
          'body', v.body
        ) order by v.language_code)
        from public.campaign_variants v
        where v.campaign_id = c.id
      ), '[]'::jsonb)
    ) end
  )
  from public.screens s
  left join lateral (
    select campaign.*
    from public.campaign_targets target
    join public.campaigns campaign on campaign.id = target.campaign_id
    where target.screen_id = s.id
      and campaign.status = 'published'
      and campaign.starts_at <= now()
      and campaign.ends_at > now()
    order by campaign.priority desc, campaign.published_at desc
    limit 1
  ) c on true
  left join public.media_assets a on a.id = c.media_asset_id
  where s.id = target_screen_id;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create trigger screens_create_default_playlist
after insert on public.screens
for each row execute function public.create_screen_default_playlist();

create trigger campaign_targets_sync_default_playlist
after insert or delete on public.campaign_targets
for each row execute function public.sync_campaign_target_playlist_item();

create trigger playlist_items_touch_playlist
after insert or update or delete on public.playlist_items
for each row execute function public.touch_playlist_from_item();

create trigger campaigns_touch_playlists
after update on public.campaigns
for each row execute function public.touch_playlists_from_campaign();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.tenants enable row level security;
alter table public.tenant_memberships enable row level security;
alter table public.screens enable row level security;
alter table public.media_assets enable row level security;
alter table public.media_asset_pages enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_variants enable row level security;
alter table public.campaign_targets enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_items enable row level security;

create policy "members can read their tenants" on public.tenants for select using (public.is_tenant_member(id));

create policy "members can read memberships" on public.tenant_memberships for select using (public.is_tenant_member(tenant_id));

create policy "owners and admins add non-owner memberships" on public.tenant_memberships
for insert with check (
  public.has_tenant_role(tenant_id, array['owner','admin']::public.app_role[])
  and role in ('editor', 'viewer')
);

create policy "owners and admins change non-owner roles" on public.tenant_memberships
for update using (
  public.has_tenant_role(tenant_id, array['owner','admin']::public.app_role[])
  and user_id <> auth.uid()
  and role <> 'owner'
)
with check (
  public.has_tenant_role(tenant_id, array['owner','admin']::public.app_role[])
  and user_id <> auth.uid()
  and role in ('admin', 'editor', 'viewer')
);

create policy "members can read screens" on public.screens for select using (public.is_tenant_member(tenant_id));
create policy "owners and admins manage screens" on public.screens for all using (public.has_tenant_role(tenant_id, array['owner','admin']::public.app_role[])) with check (public.has_tenant_role(tenant_id, array['owner','admin']::public.app_role[]));

create policy "members can read media assets" on public.media_assets
for select using (public.is_tenant_member(tenant_id));

create policy "editors can create media assets" on public.media_assets
for insert with check (
  public.has_tenant_role(tenant_id, array['owner','admin','editor']::public.app_role[])
  and created_by = auth.uid()
);

create policy "editors can update media assets" on public.media_assets
for update using (public.has_tenant_role(tenant_id, array['owner','admin','editor']::public.app_role[]))
with check (public.has_tenant_role(tenant_id, array['owner','admin','editor']::public.app_role[]));

create policy "owners and admins delete media assets" on public.media_assets
for delete using (public.has_tenant_role(tenant_id, array['owner','admin']::public.app_role[]));

create policy "members can read media asset pages" on public.media_asset_pages
for select using (
  exists (
    select 1 from public.media_assets asset
    where asset.id = asset_id and public.is_tenant_member(asset.tenant_id)
  )
);

create policy "editors can create media asset pages" on public.media_asset_pages
for insert with check (
  exists (
    select 1 from public.media_assets asset
    where asset.id = asset_id
      and public.has_tenant_role(asset.tenant_id, array['owner','admin','editor']::public.app_role[])
  )
);

create policy "members can read campaigns" on public.campaigns for select using (public.is_tenant_member(tenant_id));

create policy "authorized roles can create campaigns" on public.campaigns
for insert with check (
  created_by = auth.uid()
  and (
    public.has_tenant_role(tenant_id, array['owner','admin']::public.app_role[])
    or (
      public.has_tenant_role(tenant_id, array['editor']::public.app_role[])
      and status not in ('approved', 'published')
    )
  )
);

create policy "authorized roles can update campaigns" on public.campaigns
for update using (
  public.has_tenant_role(tenant_id, array['owner','admin']::public.app_role[])
  or (
    public.has_tenant_role(tenant_id, array['editor']::public.app_role[])
    and status not in ('approved', 'published')
  )
)
with check (
  public.has_tenant_role(tenant_id, array['owner','admin']::public.app_role[])
  or (
    public.has_tenant_role(tenant_id, array['editor']::public.app_role[])
    and status not in ('approved', 'published')
  )
);

create policy "owners and admins delete campaigns" on public.campaigns for delete using (public.has_tenant_role(tenant_id, array['owner','admin']::public.app_role[]));

create policy "members can read variants" on public.campaign_variants for select using (exists (select 1 from public.campaigns c where c.id = campaign_id and public.is_tenant_member(c.tenant_id)));

create policy "authorized roles manage variants" on public.campaign_variants
for all using (
  exists (
    select 1 from public.campaigns campaign
    where campaign.id = campaign_id
      and (
        public.has_tenant_role(campaign.tenant_id, array['owner','admin']::public.app_role[])
        or (
          public.has_tenant_role(campaign.tenant_id, array['editor']::public.app_role[])
          and campaign.status not in ('approved', 'published')
        )
      )
  )
)
with check (
  exists (
    select 1 from public.campaigns campaign
    where campaign.id = campaign_id
      and (
        public.has_tenant_role(campaign.tenant_id, array['owner','admin']::public.app_role[])
        or (
          public.has_tenant_role(campaign.tenant_id, array['editor']::public.app_role[])
          and campaign.status not in ('approved', 'published')
        )
      )
  )
);

create policy "members can read targets" on public.campaign_targets for select using (exists (select 1 from public.campaigns c where c.id = campaign_id and public.is_tenant_member(c.tenant_id)));

create policy "authorized roles manage targets" on public.campaign_targets
for all using (
  exists (
    select 1 from public.campaigns campaign
    where campaign.id = campaign_id
      and (
        public.has_tenant_role(campaign.tenant_id, array['owner','admin']::public.app_role[])
        or (
          public.has_tenant_role(campaign.tenant_id, array['editor']::public.app_role[])
          and campaign.status not in ('approved', 'published')
        )
      )
  )
)
with check (
  exists (
    select 1
    from public.campaigns campaign
    join public.screens screen on screen.id = screen_id and screen.tenant_id = campaign.tenant_id
    where campaign.id = campaign_id
      and (
        public.has_tenant_role(campaign.tenant_id, array['owner','admin']::public.app_role[])
        or (
          public.has_tenant_role(campaign.tenant_id, array['editor']::public.app_role[])
          and campaign.status not in ('approved', 'published')
        )
      )
  )
);

create policy "members can read playlists" on public.playlists
for select using (public.is_tenant_member(tenant_id));

create policy "owners and admins manage playlists" on public.playlists
for all using (public.has_tenant_role(tenant_id, array['owner','admin']::public.app_role[]))
with check (
  public.has_tenant_role(tenant_id, array['owner','admin']::public.app_role[])
  and (
    screen_id is null
    or exists (
      select 1 from public.screens screen
      where screen.id = public.playlists.screen_id
        and screen.tenant_id = public.playlists.tenant_id
    )
  )
);

create policy "members can read playlist items" on public.playlist_items
for select using (
  exists (
    select 1 from public.playlists playlist
    where playlist.id = playlist_id and public.is_tenant_member(playlist.tenant_id)
  )
);

create policy "owners and admins manage playlist items" on public.playlist_items
for all using (
  exists (
    select 1 from public.playlists playlist
    where playlist.id = playlist_id
      and public.has_tenant_role(playlist.tenant_id, array['owner','admin']::public.app_role[])
  )
)
with check (
  exists (
    select 1
    from public.playlists playlist
    join public.campaigns campaign on campaign.id = campaign_id
    where playlist.id = playlist_id
      and playlist.tenant_id = campaign.tenant_id
      and public.has_tenant_role(playlist.tenant_id, array['owner','admin']::public.app_role[])
  )
);

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

grant usage on schema public to authenticated;

grant usage on type public.campaign_status to authenticated;
grant usage on type public.media_asset_kind to authenticated;

grant select on table
  public.tenants,
  public.tenant_memberships,
  public.screens,
  public.campaigns,
  public.campaign_variants,
  public.campaign_targets
to authenticated;

grant insert, update, delete on table
  public.tenant_memberships,
  public.screens,
  public.campaigns,
  public.campaign_variants,
  public.campaign_targets
to authenticated;

grant select, insert, update, delete on table public.media_assets to authenticated;
grant select, insert on table public.media_asset_pages to authenticated;
grant select, insert, update, delete on table public.playlists, public.playlist_items to authenticated;
grant usage, select on sequence public.playlist_items_position_seq to authenticated;

revoke all on function public.is_tenant_member(uuid) from public;
grant execute on function public.is_tenant_member(uuid) to authenticated;

revoke all on function public.has_tenant_role(uuid, public.app_role[]) from public;
grant execute on function public.has_tenant_role(uuid, public.app_role[]) to authenticated;

revoke all on function public.ensure_default_playlist(uuid) from public;

revoke all on function public.reorder_playlist_items(uuid, uuid[]) from public;
grant execute on function public.reorder_playlist_items(uuid, uuid[]) to authenticated;

revoke all on function public.is_active_campaign_media(text) from public;
grant execute on function public.is_active_campaign_media(text) to anon, authenticated;

revoke all on function public.create_document_asset(uuid, uuid, text, text, bigint, jsonb) from public;
grant execute on function public.create_document_asset(uuid, uuid, text, text, bigint, jsonb) to authenticated;

revoke all on function public.create_manual_campaign(uuid, text, text, text, timestamptz, timestamptz, smallint, jsonb, uuid[]) from public;
grant execute on function public.create_manual_campaign(uuid, text, text, text, timestamptz, timestamptz, smallint, jsonb, uuid[]) to authenticated;

revoke all on function public.save_campaign_draft(uuid, text, text, text, timestamptz, timestamptz, smallint, jsonb, uuid[]) from public;
grant execute on function public.save_campaign_draft(uuid, text, text, text, timestamptz, timestamptz, smallint, jsonb, uuid[]) to authenticated;

revoke all on function public.approve_and_publish_campaign(uuid, text, text, text, timestamptz, timestamptz, smallint, jsonb, uuid[]) from public;
grant execute on function public.approve_and_publish_campaign(uuid, text, text, text, timestamptz, timestamptz, smallint, jsonb, uuid[]) to authenticated;

revoke all on function public.create_media_campaign(uuid, uuid, text, text, text, timestamptz, timestamptz, smallint, uuid[]) from public;
grant execute on function public.create_media_campaign(uuid, uuid, text, text, text, timestamptz, timestamptz, smallint, uuid[]) to authenticated;

revoke all on function public.update_media_campaign(uuid, uuid, uuid, text, text, text, timestamptz, timestamptz, smallint, uuid[]) from public;
grant execute on function public.update_media_campaign(uuid, uuid, uuid, text, text, text, timestamptz, timestamptz, smallint, uuid[]) to authenticated;

revoke all on function public.get_playback_config_for_screen(uuid) from public;
grant execute on function public.get_playback_config_for_screen(uuid) to anon, authenticated;
revoke all on function public.record_screen_heartbeat(uuid) from public;
grant execute on function public.record_screen_heartbeat(uuid) to anon, authenticated;

revoke all on function public.get_active_campaign_for_screen(uuid) from public;
grant execute on function public.get_active_campaign_for_screen(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'campaign-media',
  'campaign-media',
  false,
  262144000,
  array['image/jpeg', 'image/png', 'video/mp4', 'application/pdf']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- storage.objects is shared with the rest of the project and outlives this schema,
-- so its policies may already exist from an earlier setup or a dashboard-created
-- bucket. Dropping first keeps this section re-runnable on its own.
drop policy if exists "members can read tenant media" on storage.objects;
drop policy if exists "editors can upload tenant media" on storage.objects;
drop policy if exists "editors can remove untracked tenant media" on storage.objects;
drop policy if exists "active campaign media can be signed" on storage.objects;

create policy "members can read tenant media" on storage.objects
for select to authenticated using (
  bucket_id = 'campaign-media'
  and exists (
    select 1 from public.tenant_memberships membership
    where membership.user_id = auth.uid()
      and membership.tenant_id::text = (storage.foldername(name))[1]
  )
);

create policy "editors can upload tenant media" on storage.objects
for insert to authenticated with check (
  bucket_id = 'campaign-media'
  and exists (
    select 1 from public.tenant_memberships membership
    where membership.user_id = auth.uid()
      and membership.role in ('owner', 'admin', 'editor')
      and membership.tenant_id::text = (storage.foldername(name))[1]
  )
);

create policy "editors can remove untracked tenant media" on storage.objects
for delete to authenticated using (
  bucket_id = 'campaign-media'
  and exists (
    select 1 from public.tenant_memberships membership
    where membership.user_id = auth.uid()
      and membership.role in ('owner', 'admin', 'editor')
      and membership.tenant_id::text = (storage.foldername(name))[1]
  )
  and not exists (select 1 from public.media_assets asset where asset.storage_path = name)
  and not exists (select 1 from public.media_asset_pages page where page.storage_path = name)
);

create policy "active campaign media can be signed" on storage.objects
for select to anon using (
  bucket_id = 'campaign-media'
  and public.is_active_campaign_media(name)
);
