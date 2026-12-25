-- Requires one owner/admin in the seeded workspace. All changes roll back.
begin;
create temporary table actors as
select user_id as manager from public.tenant_memberships
where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and role in ('owner','admin') limit 1;
grant select on actors to authenticated;
insert into auth.users (id, email) values
  ('c1000000-0000-4000-8000-000000000001', 'template-editor@example.invalid'),
  ('c1000000-0000-4000-8000-000000000002', 'template-viewer@example.invalid'),
  ('c1000000-0000-4000-8000-000000000003', 'template-outsider@example.invalid');
insert into public.tenant_memberships (tenant_id, user_id, role) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1000000-0000-4000-8000-000000000001', 'editor'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1000000-0000-4000-8000-000000000002', 'viewer');

create function pg_temp.save_template(template_name text) returns void language sql as $$
  insert into public.notice_templates (tenant_id, name, urgency, display_duration_seconds, copy_blocks)
  values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', template_name, 'normal', 10, '[{"languageCode":"en"}]');
$$;

select set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000001', true);
set local role authenticated;
select pg_temp.save_template('SQL test');
do $$
begin
  begin
    perform pg_temp.save_template('SQL test');
    raise exception 'Two templates share a name';
  exception when unique_violation then null;
  end;
  begin
    update public.notice_templates set name = 'Changed';
    raise exception 'A template was edited in place';
  exception when insufficient_privilege then null;
  end;
  delete from public.notice_templates where name = 'SQL test';
  if not exists (select 1 from public.notice_templates where name = 'SQL test') then raise exception 'Editor deleted a template'; end if;
end;
$$;

select set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000002', true);
do $$
begin
  if not exists (select 1 from public.notice_templates where name = 'SQL test') then raise exception 'Viewer cannot read templates'; end if;
  begin
    perform pg_temp.save_template('Viewer');
    raise exception 'Viewer saved a template';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000003', true);
do $$
begin
  if exists (select 1 from public.notice_templates) then raise exception 'Another workspace can read templates'; end if;
  begin
    perform pg_temp.save_template('Outsider');
    raise exception 'Another workspace saved a template here';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', manager::text, true) from actors;
do $$
begin
  delete from public.notice_templates where name = 'SQL test';
  if exists (select 1 from public.notice_templates where name = 'SQL test') then raise exception 'Manager could not delete a template'; end if;
end;
$$;
reset role;

set local role anon;
do $$
begin
  perform 1 from public.notice_templates;
  raise exception 'Visitors can read templates';
exception when insufficient_privilege then null;
end;
$$;
rollback;
