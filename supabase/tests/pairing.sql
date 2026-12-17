-- Requires the seeded screens and one owner/admin. All changes roll back.
begin;
select set_config('request.jwt.claim.sub', user_id::text, true) from public.tenant_memberships
where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and role in ('owner','admin') limit 1;

do $$
begin
  if auth.uid() is null then raise exception 'Missing test membership'; end if;
  if has_function_privilege('anon', 'public.get_playback_config_for_screen(uuid)', 'execute')
    or has_function_privilege('authenticated', 'public.get_active_campaign_for_screen(uuid)', 'execute')
    or has_function_privilege('authenticated', 'public.record_screen_heartbeat(uuid)', 'execute')
    or has_function_privilege('anon', 'public.device_status(text,text)', 'execute')
    or has_function_privilege('authenticated', 'public.device_playback(uuid,text,boolean)', 'execute')
    or has_column_privilege('authenticated', 'public.screens', 'last_seen_at', 'update')
    or has_column_privilege('authenticated', 'public.screen_devices', 'token_hash', 'select')
    or exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'active campaign media can be signed')
    then raise exception 'Unrestricted player access remains'; end if;
end;
$$;

delete from public.screen_pair_attempts where user_id = auth.uid();
delete from public.screen_devices where screen_id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222')
  or pairing_code in ('012345','009911');
update public.screens set last_seen_at = null where id = '11111111-1111-4111-8111-111111111111';
select public.device_status(repeat('a',64), '012345');
select public.device_status(repeat('b',64), '009911');
update public.screen_devices set expires_at = now() - interval '1 second' where pairing_code = '009911';

set local role authenticated;
do $$
declare
  screen constant uuid := '11111111-1111-4111-8111-111111111111';
  other constant uuid := '22222222-2222-4222-8222-222222222222';
begin
  if public.preview_screen_playback(screen) is null then raise exception 'Member preview failed'; end if;
  if exists (select 1 from public.screens where id = screen and last_seen_at is not null) then raise exception 'Preview sent heartbeat'; end if;
  if public.manage_screen_device(screen, '009911') <> 'invalid' then raise exception 'Expired code accepted'; end if;
  if public.manage_screen_device(screen, '012345') <> 'ok' then raise exception 'Pairing failed'; end if;
  if public.manage_screen_device(other, '012345') <> 'invalid' then raise exception 'Code reused'; end if;
  if public.manage_screen_device(screen, '012345') <> 'occupied' then raise exception 'Existing device overwritten'; end if;
  if not exists (select 1 from public.screen_devices where screen_id = screen) then raise exception 'Manager cannot see pairing'; end if;
end;
$$;
reset role;
do $$
declare
  screen constant uuid := '11111111-1111-4111-8111-111111111111';
begin
  if public.device_playback(screen, repeat('b',64), true) is not null then raise exception 'Invalid credential accepted'; end if;
  if public.device_playback('22222222-2222-4222-8222-222222222222', repeat('a',64), true) is not null then raise exception 'Wrong screen accepted'; end if;
  if public.device_playback(screen, repeat('a',64), true) is null then raise exception 'Valid credential denied'; end if;
  if not exists (select 1 from public.screens where id = screen and last_seen_at is not null) then raise exception 'Missing heartbeat'; end if;
  if public.manage_screen_device(screen, null, (select id from public.screen_devices where screen_id = screen)) <> 'ok' then raise exception 'Disconnect failed'; end if;
  if public.device_playback(screen, repeat('a',64), true) is not null then raise exception 'Revoked credential accepted'; end if;
  if exists (select 1 from public.screens where id = screen and last_seen_at is not null) then raise exception 'Heartbeat survived revocation'; end if;
  for i in 1..5 loop
    perform public.manage_screen_device(screen, '009911');
  end loop;
  if public.manage_screen_device(screen, '009911') <> 'limited' then raise exception 'Missing rate limit'; end if;
end;
$$;
update public.tenant_memberships set role = 'editor' where user_id = auth.uid() and tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local role authenticated;
do $$
begin
  if public.manage_screen_device('11111111-1111-4111-8111-111111111111', '012345') <> 'forbidden'
    then raise exception 'Editor can manage devices'; end if;
end;
$$;
rollback;
