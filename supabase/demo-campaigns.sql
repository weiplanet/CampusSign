-- Five idempotent campaigns for the seeded Wei Education demo tenant.
-- Prerequisites: run all migrations, seed.sql, and create an owner/admin membership.
-- Rerunning this script refreshes the same five campaigns with times relative to now().
-- Every campaign is authored by hand: the copy blocks below are the multilingual
-- variants a staff member would type in the studio editor, one per language.

begin;

create temporary table demo_actor on commit drop as
select user_id
from public.tenant_memberships
where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  and role in ('owner', 'admin')
order by case role when 'owner' then 0 else 1 end, created_at
limit 1;

do $$
begin
  if not exists (select 1 from demo_actor) then
    raise exception 'Create an owner/admin membership for Wei Education before running demo-campaigns.sql';
  end if;
end;
$$;

create temporary table demo_campaign_seed (
  id uuid primary key,
  title text not null,
  urgency text not null,
  timezone text not null,
  status public.campaign_status not null,
  priority smallint not null,
  starts_at timestamptz,
  ends_at timestamptz,
  approved_at timestamptz,
  published_at timestamptz,
  display_duration_seconds smallint not null,
  blocks jsonb not null,
  targets uuid[] not null
) on commit drop;

insert into demo_campaign_seed (
  id, title, urgency, timezone, status, priority, starts_at, ends_at,
  approved_at, published_at, display_duration_seconds, blocks, targets
)
values
  -- Live emergency notice, English and Traditional Chinese.
  (
    'c0000000-0000-4000-8000-000000000001',
    'Broadway building closed — water main break',
    'emergency',
    'America/Vancouver',
    'published', 100, now() - interval '20 minutes', now() + interval '6 hours',
    now() - interval '22 minutes', now() - interval '20 minutes',
    18,
    jsonb_build_array(
      jsonb_build_object(
        'languageCode', 'en',
        'languageName', 'English',
        'headline', 'Broadway building is closed today',
        'body', 'A water main break has closed the Broadway building. All Vancouver classes move online from 1 PM. Check your student email for the class link.'
      ),
      jsonb_build_object(
        'languageCode', 'zh-Hant',
        'languageName', 'Traditional Chinese',
        'headline', '百老匯大樓今日關閉',
        'body', '因水管爆裂，百老匯大樓今日關閉。溫哥華校區所有課程自下午一時起改為線上進行，請查看學生電子郵件取得上課連結。'
      )
    ),
    array['11111111-1111-4111-8111-111111111111'::uuid, '22222222-2222-4222-8222-222222222222'::uuid]
  ),
  -- Live operational notice for the Toronto campus, English and French.
  (
    'c0000000-0000-4000-8000-000000000002',
    'Toronto reception relocated during lobby works',
    'important',
    'America/Toronto',
    'published', 50, now() - interval '2 hours', now() + interval '10 days',
    now() - interval '2 hours 5 minutes', now() - interval '2 hours',
    14,
    jsonb_build_array(
      jsonb_build_object(
        'languageCode', 'en',
        'languageName', 'English',
        'headline', 'Reception has moved to Level 2',
        'body', 'Visitor check-in is on Level 2 while the ground floor lobby is renovated. Take the elevators beside the main stairs. Accessible entry is unchanged.'
      ),
      jsonb_build_object(
        'languageCode', 'fr',
        'languageName', 'French',
        'headline', 'La réception a déménagé au niveau 2',
        'body', 'L''accueil des visiteurs se fait au niveau 2 pendant la rénovation du hall du rez-de-chaussée. Prenez les ascenseurs à côté de l''escalier principal. L''entrée accessible reste inchangée.'
      )
    ),
    array['33333333-3333-4333-8333-333333333333'::uuid]
  ),
  -- Scheduled for next week, English plus Punjabi plus Simplified Chinese.
  (
    'c0000000-0000-4000-8000-000000000003',
    'Fall term registration opens next Monday',
    'normal',
    'America/Vancouver',
    'published', 0,
    date_trunc('day', now()) + interval '7 days 9 hours',
    date_trunc('day', now()) + interval '12 days 18 hours',
    now() - interval '1 day', now() - interval '1 day',
    12,
    jsonb_build_array(
      jsonb_build_object(
        'languageCode', 'en',
        'languageName', 'English',
        'headline', 'Fall registration opens Monday at 9 AM',
        'body', 'Returning students can register for fall courses in the student portal from Monday at 9 AM. Advisors are in the student lounge all week to help you plan.'
      ),
      jsonb_build_object(
        'languageCode', 'pa',
        'languageName', 'Punjabi',
        'headline', 'ਪਤਝੜ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਸੋਮਵਾਰ ਸਵੇਰੇ 9 ਵਜੇ ਸ਼ੁਰੂ',
        'body', 'ਵਾਪਸ ਆ ਰਹੇ ਵਿਦਿਆਰਥੀ ਸੋਮਵਾਰ ਸਵੇਰੇ 9 ਵਜੇ ਤੋਂ ਵਿਦਿਆਰਥੀ ਪੋਰਟਲ ਵਿੱਚ ਪਤਝੜ ਦੇ ਕੋਰਸਾਂ ਲਈ ਰਜਿਸਟਰ ਕਰ ਸਕਦੇ ਹਨ। ਸਲਾਹਕਾਰ ਸਾਰਾ ਹਫ਼ਤਾ ਵਿਦਿਆਰਥੀ ਲਾਉਂਜ ਵਿੱਚ ਮਦਦ ਲਈ ਹਾਜ਼ਰ ਰਹਿਣਗੇ।'
      ),
      jsonb_build_object(
        'languageCode', 'zh-Hans',
        'languageName', 'Simplified Chinese',
        'headline', '秋季学期选课周一上午九时开放',
        'body', '在读学生可从周一上午九时起在学生门户网站选修秋季课程。本周内学生休息室均有顾问老师协助你安排课表。'
      )
    ),
    array['11111111-1111-4111-8111-111111111111'::uuid, '33333333-3333-4333-8333-333333333333'::uuid]
  ),
  -- Draft awaiting an owner or admin approval, English only.
  (
    'c0000000-0000-4000-8000-000000000004',
    'Student services drop-in advising',
    'normal',
    'America/Vancouver',
    'draft', 0, null, null,
    null, null,
    12,
    jsonb_build_array(
      jsonb_build_object(
        'languageCode', 'en',
        'languageName', 'English',
        'headline', 'Drop-in advising every Tuesday',
        'body', 'Student services runs drop-in advising in the student lounge every Tuesday from 11 AM to 3 PM. No appointment needed — bring your student card.'
      )
    ),
    array['22222222-2222-4222-8222-222222222222'::uuid]
  ),
  -- Finished last week, kept so the studio list shows an expired campaign.
  (
    'c0000000-0000-4000-8000-000000000005',
    'Exam week quiet hours in the student lounge',
    'important',
    'America/Vancouver',
    'expired', 50, now() - interval '10 days', now() - interval '3 days',
    now() - interval '11 days', now() - interval '11 days',
    10,
    jsonb_build_array(
      jsonb_build_object(
        'languageCode', 'en',
        'languageName', 'English',
        'headline', 'Quiet hours during exam week',
        'body', 'The student lounge is a silent study space from 8 AM to 8 PM this week. Group study rooms can be booked at reception.'
      ),
      jsonb_build_object(
        'languageCode', 'es',
        'languageName', 'Spanish',
        'headline', 'Horario de silencio en la semana de exámenes',
        'body', 'Esta semana el salón estudiantil es una zona de estudio en silencio de 8 AM a 8 PM. Las salas de estudio en grupo se reservan en recepción.'
      )
    ),
    array['22222222-2222-4222-8222-222222222222'::uuid]
  );

do $$
begin
  if exists (
    select 1
    from demo_campaign_seed seed
    cross join lateral unnest(seed.targets) as target(screen_id)
    left join public.screens screen
      on screen.id = target.screen_id
      and screen.tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    where screen.id is null
  ) then
    raise exception 'Run seed.sql before demo-campaigns.sql';
  end if;
end;
$$;

delete from public.campaign_targets
where campaign_id in (select id from demo_campaign_seed);

delete from public.campaign_variants
where campaign_id in (select id from demo_campaign_seed);

insert into public.campaigns (
  id, tenant_id, title, urgency, timezone, display_duration_seconds,
  status, priority, starts_at, ends_at,
  created_by, approved_by, approved_at, published_at, updated_at
)
select
  seed.id,
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  seed.title,
  seed.urgency,
  seed.timezone,
  seed.display_duration_seconds,
  seed.status,
  seed.priority,
  seed.starts_at,
  seed.ends_at,
  actor.user_id,
  case when seed.status in ('published', 'expired') then actor.user_id end,
  seed.approved_at,
  seed.published_at,
  now()
from demo_campaign_seed seed
cross join demo_actor actor
on conflict (id) do update set
  tenant_id = excluded.tenant_id,
  title = excluded.title,
  urgency = excluded.urgency,
  timezone = excluded.timezone,
  display_duration_seconds = excluded.display_duration_seconds,
  status = excluded.status,
  priority = excluded.priority,
  starts_at = excluded.starts_at,
  ends_at = excluded.ends_at,
  created_by = excluded.created_by,
  approved_by = excluded.approved_by,
  approved_at = excluded.approved_at,
  published_at = excluded.published_at,
  updated_at = excluded.updated_at;

insert into public.campaign_variants (
  campaign_id, language_code, language_name, headline, body
)
select
  seed.id,
  block->>'languageCode',
  block->>'languageName',
  block->>'headline',
  block->>'body'
from demo_campaign_seed seed
cross join lateral jsonb_array_elements(seed.blocks) as copy_block(block);

insert into public.campaign_targets (campaign_id, screen_id)
select seed.id, target.screen_id
from demo_campaign_seed seed
cross join lateral unnest(seed.targets) as target(screen_id);

commit;

select
  campaign.id,
  campaign.title,
  campaign.status,
  campaign.urgency,
  campaign.starts_at,
  campaign.ends_at,
  count(distinct target.screen_id) as target_count,
  count(distinct variant.language_code) as language_count
from public.campaigns campaign
left join public.campaign_targets target on target.campaign_id = campaign.id
left join public.campaign_variants variant on variant.campaign_id = campaign.id
where campaign.id between 'c0000000-0000-4000-8000-000000000001' and 'c0000000-0000-4000-8000-000000000005'
group by campaign.id
order by campaign.id;
