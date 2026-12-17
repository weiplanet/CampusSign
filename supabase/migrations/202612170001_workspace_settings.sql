-- Small inline Studio marks are tenant-private and require no new storage bucket.
alter table public.tenants add column logo text
  check (logo is null or (
    octet_length(logo) <= 32768
    and logo ~ '^data:image/webp;base64,UklGR[A-Za-z0-9+/]{11,}={0,2}$'
  ));

revoke update on public.tenants from authenticated;
grant update (name, timezone, default_language_code, logo) on public.tenants to authenticated;

create policy "managers update workspace settings" on public.tenants
for update to authenticated
using (public.has_tenant_role(id, array['owner','admin']::public.app_role[]))
with check (
  public.has_tenant_role(id, array['owner','admin']::public.app_role[])
  and char_length(btrim(name)) between 2 and 120
  and default_language_code in ('en','fr','es','zh-Hans','zh-Hant','pa','tl','ar','ko','ja','vi')
  and timezone in (select zone.name from pg_catalog.pg_timezone_names as zone)
);
