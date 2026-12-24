-- Keep every phone link name for the workspace that first used it. Printed QR codes
-- outlive the screen, so a removed link must never open another workspace's page.
begin;

create table public.phone_links (
  slug text primary key,
  -- Null once the workspace is gone. The name stays reserved.
  tenant_id uuid references public.tenants(id) on delete set null
);
alter table public.phone_links enable row level security;
revoke all on public.phone_links from public, anon, authenticated;

create function public.reserve_phone_link()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.phone_links (slug, tenant_id) values (new.phone_slug, new.tenant_id)
  on conflict (slug) do nothing;
  if not exists (select 1 from public.phone_links where slug = new.phone_slug and tenant_id = new.tenant_id) then
    raise exception 'This link name is already used' using errcode = 'unique_violation';
  end if;
  return new;
end;
$$;
revoke execute on function public.reserve_phone_link() from public, anon, authenticated;

create trigger screens_reserve_phone_link
before insert or update of phone_slug on public.screens
for each row when (new.phone_slug is not null)
execute function public.reserve_phone_link();

insert into public.phone_links (slug, tenant_id)
select phone_slug, tenant_id from public.screens where phone_slug is not null;

commit;
