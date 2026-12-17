-- Rehearsal reset for the seeded Wei Education tenant.
-- Run in the Supabase SQL editor as a project administrator.
-- Memberships, invited users, tenant settings, and screens are preserved.

begin;

-- Campaign copy and screen targets cascade from public.campaigns, but are cleared
-- explicitly so the reset is readable and safe to run on a partially seeded tenant.
delete from public.campaign_variants
where campaign_id in (
  select id from public.campaigns
  where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
);

delete from public.campaign_targets
where campaign_id in (
  select id from public.campaigns
  where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
);

delete from public.campaigns
where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

update public.screens
set
  name = reset_values.name,
  campus = reset_values.campus,
  location = reset_values.location,
  tags = reset_values.tags,
  orientation = reset_values.orientation::public.screen_orientation
from (
  values
    ('11111111-1111-4111-8111-111111111111'::uuid, 'Main entrance', 'Vancouver', 'Broadway building · Ground floor', array['Entrance','Public']::text[], 'landscape'),
    ('22222222-2222-4222-8222-222222222222'::uuid, 'Student lounge', 'Vancouver', 'Broadway building · Level 2', array['Student lounge','Students']::text[], 'landscape'),
    ('33333333-3333-4333-8333-333333333333'::uuid, 'Reception', 'Toronto', 'University Avenue · Ground floor', array['Reception','Public']::text[], 'portrait')
) as reset_values(id, name, campus, location, tags, orientation)
where public.screens.id = reset_values.id
  and public.screens.tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

commit;
