-- Apply with the paired player release. Existing screen URLs no longer grant access.
begin;

revoke execute on function public.get_playback_config_for_screen(uuid),
  public.get_active_campaign_for_screen(uuid), public.record_screen_heartbeat(uuid),
  public.is_active_campaign_media(text) from public, anon, authenticated;
drop policy if exists "active campaign media can be signed" on storage.objects;

-- A device is bound to a screen in a single workspace. Managers can edit screen
-- metadata, but cannot transfer an existing device or write a heartbeat directly.
revoke insert, update on public.screens from public, anon, authenticated;
grant insert (tenant_id,name,campus,location,tags,orientation,timezone),
  update (name,campus,location,tags,orientation,timezone) on public.screens to authenticated;
update public.screens set last_seen_at = null where last_seen_at is not null;

create table public.screen_devices (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  pairing_code text unique check (pairing_code ~ '^[0-9]{6}$'),
  expires_at timestamptz not null default (now() + interval '5 minutes'),
  screen_id uuid unique references public.screens(id) on delete cascade,
  paired_at timestamptz,
  check ((screen_id is null and pairing_code is not null and paired_at is null)
      or (screen_id is not null and pairing_code is null and paired_at is not null))
);
create table public.screen_pair_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  attempts integer not null
);
alter table public.screen_devices enable row level security;
alter table public.screen_pair_attempts enable row level security;
revoke all on public.screen_devices, public.screen_pair_attempts from public, anon, authenticated;
grant select (id, screen_id, paired_at, expires_at) on public.screen_devices to authenticated;
create policy "managers see paired device metadata" on public.screen_devices for select to authenticated
using (exists (select 1 from public.screens s where s.id = screen_id
  and public.has_tenant_role(s.tenant_id, array['owner','admin']::public.app_role[])));

-- The Next server supplies a cryptographically random code and a token digest.
-- A refresh reuses the existing challenge; polling never extends its lifetime.
create function public.device_status(device_hash text, new_code text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  device public.screen_devices;
begin
  select * into device from public.screen_devices
    where token_hash = device_hash and expires_at > now();
  if not found then
    if new_code is null then return null; end if;
    perform pg_advisory_xact_lock(17290021);
    delete from public.screen_devices where expires_at <= now() and screen_id is null;
    if (select count(*) from public.screen_devices where screen_id is null) >= 500 then
      return jsonb_build_object('busy', true);
    end if;
    insert into public.screen_devices(token_hash, pairing_code)
      values (device_hash, new_code) returning * into device;
  end if;
  return jsonb_build_object('screenId', device.screen_id, 'code', device.pairing_code, 'expiresAt', device.expires_at);
end;
$$;

create function public.manage_screen_device(target_screen_id uuid, code text default null, disconnect_id uuid default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  tries integer;
begin
  perform 1 from public.screens s where s.id = target_screen_id
    and public.has_tenant_role(s.tenant_id, array['owner','admin']::public.app_role[]) for update;
  if not found then return 'forbidden'; end if;
  if disconnect_id is not null then
    delete from public.screen_devices where screen_id = target_screen_id and id = disconnect_id;
    if not found then return 'changed'; end if;
  else
    if exists (select 1 from public.screen_devices where screen_id = target_screen_id and expires_at > now())
      then return 'occupied'; end if;
    insert into public.screen_pair_attempts as a (user_id, started_at, attempts) values (auth.uid(), now(), 1)
    on conflict (user_id) do update set
      started_at = case when a.started_at <= now() - interval '5 minutes' then now() else a.started_at end,
      attempts = case when a.started_at <= now() - interval '5 minutes' then 1 else a.attempts + 1 end
    returning attempts into tries;
    if tries > 5 then return 'limited'; end if;
    delete from public.screen_devices where screen_id = target_screen_id and expires_at <= now();
    update public.screen_devices set pairing_code = null, screen_id = target_screen_id,
      paired_at = now(), expires_at = now() + interval '365 days'
      where pairing_code = code and expires_at > now() and screen_id is null;
    if not found then return 'invalid'; end if;
    delete from public.screen_pair_attempts where user_id = auth.uid();
  end if;
  update public.screens set last_seen_at = null where id = target_screen_id;
  return 'ok';
end;
$$;

create function public.device_playback(target_screen_id uuid, device_hash text, heartbeat boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  school uuid;
begin
  -- Lock in the same order as disconnect, so a late poll cannot revive a device.
  select tenant_id into school from public.screens where id = target_screen_id for update;
  if school is null or not exists (select 1 from public.screen_devices
    where screen_id = target_screen_id and token_hash = device_hash and expires_at > now())
    then return null; end if;
  if heartbeat then
    update public.screens set last_seen_at = now() where id = target_screen_id
      and (last_seen_at is null or last_seen_at < now() - interval '30 seconds');
  end if;
  return jsonb_build_object('tenantId', school, 'payload', public.get_playback_config_for_screen(target_screen_id));
end;
$$;

create function public.preview_screen_playback(target_screen_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tenantId', s.tenant_id, 'payload', public.get_playback_config_for_screen(s.id))
  from public.screens s where s.id = target_screen_id and public.is_tenant_member(s.tenant_id);
$$;

revoke execute on function public.device_status(text,text), public.device_playback(uuid,text,boolean),
  public.manage_screen_device(uuid,text,uuid), public.preview_screen_playback(uuid) from public, anon, authenticated;
grant execute on function public.device_status(text,text), public.device_playback(uuid,text,boolean) to service_role;
grant execute on function public.manage_screen_device(uuid,text,uuid), public.preview_screen_playback(uuid) to authenticated;
commit;
