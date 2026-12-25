-- Reusable announcement wording. A template never reaches a screen by itself: using one
-- fills in a new draft, which goes through the usual checks and approval.
begin;

create table public.notice_templates (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  urgency text not null check (urgency in ('normal', 'important', 'emergency')),
  display_duration_seconds smallint not null check (display_duration_seconds between 5 and 60),
  copy_blocks jsonb not null check (jsonb_typeof(copy_blocks) = 'array' and octet_length(copy_blocks::text) <= 32768),
  created_at timestamptz not null default now(),
  unique (tenant_id, name)
);

alter table public.notice_templates enable row level security;
revoke all on public.notice_templates from public, anon, authenticated;
grant select, delete on public.notice_templates to authenticated;
grant insert (tenant_id, name, urgency, display_duration_seconds, copy_blocks) on public.notice_templates to authenticated;

create policy "members can read notice templates" on public.notice_templates
for select to authenticated using (public.is_tenant_member(tenant_id));

create policy "editors can save notice templates" on public.notice_templates
for insert to authenticated with check (public.has_tenant_role(tenant_id, array['owner','admin','editor']::public.app_role[]));

create policy "owners and admins can delete notice templates" on public.notice_templates
for delete to authenticated using (public.has_tenant_role(tenant_id, array['owner','admin']::public.app_role[]));

commit;
