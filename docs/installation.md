# Install CampusSign with Supabase

For a quick tour without a database, use the [local demo](../README.md#try-it-locally). For a development database, use [local Supabase](deployment.md#local-supabase). This guide covers Supabase Cloud. All file paths below are relative to the repository root.

Studio loads workspaces from the signed-in user's memberships. Each connected display needs a paired browser. See [the access model](../SECURITY.md).

## Upgrading

Apply only missing migrations in filename order. Do not rerun the baseline or seed.

| Most recent migration installed | Next step |
| --- | --- |
| Initial schema | Apply [workspace settings](../supabase/migrations/202612170001_workspace_settings.sql), then the migrations below in order |
| Workspace settings | Apply [screen pairing](../supabase/migrations/202612170002_screen_pairing.sql) and [media permissions](../supabase/migrations/202612170003_media_approval_boundaries.sql), then the migrations below in order |
| Screen pairing | Run [media permissions](../supabase/migrations/202612170003_media_approval_boundaries.sql), then the migrations below in order, in the Supabase SQL Editor. Existing devices stay paired. |
| Media permissions | Run [member removal](../supabase/migrations/202612240001_member_removal.sql), then [phone notices](../supabase/migrations/202612240002_phone_notices.sql), [reserved phone links](../supabase/migrations/202612240003_reserve_phone_links.sql), [phone media](../supabase/migrations/202612240004_phone_media.sql), [notice templates](../supabase/migrations/202612240005_notice_templates.sql), [recurring notices](../supabase/migrations/202612240006_recurring_notices.sql), [offline expiry](../supabase/migrations/202612240007_offline_expiry.sql), [standby notices](../supabase/migrations/202612240008_standby_notices.sql) and [offline fallback](../supabase/migrations/202612240009_offline_fallback.sql). |
| Member removal | Run [phone notices](../supabase/migrations/202612240002_phone_notices.sql), [reserved phone links](../supabase/migrations/202612240003_reserve_phone_links.sql), [phone media](../supabase/migrations/202612240004_phone_media.sql), [notice templates](../supabase/migrations/202612240005_notice_templates.sql), [recurring notices](../supabase/migrations/202612240006_recurring_notices.sql), [offline expiry](../supabase/migrations/202612240007_offline_expiry.sql), [standby notices](../supabase/migrations/202612240008_standby_notices.sql) and [offline fallback](../supabase/migrations/202612240009_offline_fallback.sql). |
| Phone notices | Run [reserved phone links](../supabase/migrations/202612240003_reserve_phone_links.sql), then [phone media](../supabase/migrations/202612240004_phone_media.sql), [notice templates](../supabase/migrations/202612240005_notice_templates.sql), [recurring notices](../supabase/migrations/202612240006_recurring_notices.sql), [offline expiry](../supabase/migrations/202612240007_offline_expiry.sql), [standby notices](../supabase/migrations/202612240008_standby_notices.sql) and [offline fallback](../supabase/migrations/202612240009_offline_fallback.sql). |
| Reserved phone links | Run [phone media](../supabase/migrations/202612240004_phone_media.sql), then [notice templates](../supabase/migrations/202612240005_notice_templates.sql), [recurring notices](../supabase/migrations/202612240006_recurring_notices.sql), [offline expiry](../supabase/migrations/202612240007_offline_expiry.sql), [standby notices](../supabase/migrations/202612240008_standby_notices.sql) and [offline fallback](../supabase/migrations/202612240009_offline_fallback.sql), before deploying the matching app version. |
| Phone media | Run [notice templates](../supabase/migrations/202612240005_notice_templates.sql), then [recurring notices](../supabase/migrations/202612240006_recurring_notices.sql), [offline expiry](../supabase/migrations/202612240007_offline_expiry.sql), [standby notices](../supabase/migrations/202612240008_standby_notices.sql) and [offline fallback](../supabase/migrations/202612240009_offline_fallback.sql), before deploying the matching app version. |
| Notice templates | Run [recurring notices](../supabase/migrations/202612240006_recurring_notices.sql), then [offline expiry](../supabase/migrations/202612240007_offline_expiry.sql), [standby notices](../supabase/migrations/202612240008_standby_notices.sql) and [offline fallback](../supabase/migrations/202612240009_offline_fallback.sql), before deploying the matching app version. |
| Recurring notices | Run [offline expiry](../supabase/migrations/202612240007_offline_expiry.sql), then [standby notices](../supabase/migrations/202612240008_standby_notices.sql) and [offline fallback](../supabase/migrations/202612240009_offline_fallback.sql). Reload each TV after deploying. |
| Offline expiry | Run [standby notices](../supabase/migrations/202612240008_standby_notices.sql), then [offline fallback](../supabase/migrations/202612240009_offline_fallback.sql), before deploying the matching app version. |
| Standby notices | Run [offline fallback](../supabase/migrations/202612240009_offline_fallback.sql). Reload each TV after deploying. |
| Offline fallback | No additional beta SQL is needed. |

The media permissions migration protects approved files from direct edits. Custom clients must upload a new asset for replacements and use `create_document_asset` for PDFs. The migration does not rewrite existing media, campaigns or schedules.

**Only if adding screen pairing for the first time:** Set `SUPABASE_SERVICE_ROLE_KEY` on the server and the correct HTTPS origin in `NEXT_PUBLIC_SITE_URL`. Deploy the paired player release and run the pairing migration together during a maintenance window. The migration immediately disables old public playback and heartbeat access, clears old last-seen times and removes the anonymous Storage policy. Reload each TV at `/pair` and follow the steps below. Old browser tabs may keep showing cached content until reloaded. Reverting just the application will not bring legacy players back online.

## Access by role

| Capability | Owner | Admin | Editor | Viewer |
| --- | :---: | :---: | :---: | :---: |
| View Studio, campaigns, screens, and players | Yes | Yes | Yes | Yes |
| Write and edit announcement drafts | Yes | Yes | Yes | No |
| Save announcements as templates and use them | Yes | Yes | Yes | No |
| Delete templates | Yes | Yes | No | No |
| Upload media | Yes | Yes | Yes | No |
| Delete unused media | Yes | Yes | No | No |
| Approve/publish campaigns and schedule media | Yes | Yes | No | No |
| Add, edit or remove screens | Yes | Yes | No | No |
| Pair and disconnect displays | Yes | Yes | No | No |
| Invite and remove members, change roles | Yes | Yes | No | No |
| Change workspace settings | Yes | Yes | No | No |

The owner role is protected. Owners and admins can assign admin, editor, or viewer access, but invitations initially support editor and viewer roles.

## Getting started

### Prerequisites

- Node.js 24 (the version used in CI)
- npm
- A Supabase Cloud project for authenticated and persistent operation

This guide uses the Supabase dashboard SQL editor. Start from a fresh clone of [CampusSign](https://github.com/weiplanet/CampusSign).

### 1. Create the database

1. Create a Supabase Cloud project.
2. Open **SQL Editor** and run each file in [supabase/migrations](../supabase/migrations) once, in filename order, from `202607210001_initial_schema.sql` through `202612240009_offline_fallback.sql`.
3. Add `http://localhost:3000/accept-invite`, `http://localhost:3000/reset-password` and the deployed equivalents to the Supabase Auth allowed redirect URLs.
4. Disable new public sign-ups in Supabase Auth for an invitation-only installation. Add the initial owner from the dashboard as described below.

### 2. Confirm the Storage bucket

Media upload needs the private `campaign-media` bucket. The pairing migration removes the old anonymous read policy; three member policies remain.

Check it in the SQL editor:

```sql
select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'campaign-media';

select policyname
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;
```

Expect one bucket row — private, 262144000 bytes, four MIME types — and these three policies:

- `editors can remove untracked tenant media`
- `editors can upload tenant media`
- `members can read tenant media`

If a policy is missing, restore only the affected member policy from the baseline. Do not restore the legacy `active campaign media can be signed` policy.

### 3. Create a workspace

Choose a new workspace or the sample data below. For a new workspace, create the first owner under **Authentication → Users**, then substitute the school name, timezone and Auth user UUID in the SQL editor:

```sql
with school as (
  insert into public.tenants (name, timezone)
  values ('Cedar Heights School', 'America/Toronto') returning id
)
insert into public.tenant_memberships (tenant_id, user_id, role)
select id, '<auth-user-uuid>'::uuid, 'owner' from school;
```

Continue to step 4. You can add screens from Studio once signed in.

#### Alternative: load the sample data

Steps 1 and 2 are required. Steps 3 and 4 are optional demo fixtures.

1. `supabase/seed.sql` — creates the Wei Education demo tenant and its three screens.
2. Create your own user under **Authentication → Users** (email and password), then make it the tenant owner. The statement is commented at the end of `supabase/seed.sql`:

   ```sql
   insert into public.tenant_memberships (tenant_id, user_id, role)
   values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '<auth-user-uuid>', 'owner');
   ```

   Take `<auth-user-uuid>` from the user row in the dashboard, or from `select id from auth.users where email = '...'`.
3. `supabase/demo-campaigns.sql` — five campaigns in active, scheduled, draft, and expired states. It requires the seeded screens and an `owner` or `admin` membership in the demo tenant, and raises an exception if either is missing. It is idempotent and refreshes schedules relative to the time it runs.
4. `supabase/demo-viewer.sql` — grants read-only access to the demo tenant. Create `viewer@campussign.demo` under **Authentication → Users** first; the script looks the account up by email and raises an exception if it does not exist.

`supabase/reset-demo.sql` is optional: run it before a rehearsal to delete seeded-tenant campaigns and restore the three screens while preserving the tenant and its memberships.


### 4. Configure `.env.local`

Copy `.env.example` to `.env.local`. Set both public Supabase values and the server key for connected displays.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-or-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-server-only-service-role-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

| Variable | Where the value comes from | Exposure |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase dashboard, **Project Settings → Data API → Project URL** (labelled **Project Settings → API** in older projects) | Sent to the browser |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase dashboard, **Project Settings → API Keys → anon / publishable key** | Sent to the browser |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase dashboard, **Project Settings → API Keys → service_role secret key** | Server only — never prefix it with `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_SITE_URL` | Not a Supabase value: the origin the app is served from, `http://localhost:3000` locally | Sent to the browser |

`SUPABASE_SERVICE_ROLE_KEY` is required for device pairing, device playback, invitations and member email lookup. It bypasses RLS and must stay server-side.

### 5. Run the app

```bash
npm ci
npm run doctor
npm run dev
```

Open [the home page](http://localhost:3000) and choose **Sign in**. Use the owner account from step 3. If you belong to more than one workspace, choose one and use **Switch workspace** in the sidebar to change it later.

In **Settings**, owners and admins can change the organization name, upload or remove a Studio logo (PNG, JPEG or WebP up to 2 MB), and set a timezone and default announcement language. The browser converts the logo to a small WebP thumbnail. New schedules inherit the workspace timezone; existing campaign times and explicit screen timezone overrides are preserved.

### Reuse announcement wording

Choose **Save as template** while writing or editing an announcement. A template keeps the wording in every language, the priority and the display time, but not the dates or screens. To use one, choose **Create announcement** and pick it under **Start from a template**. It fills in the form, and the draft still needs an owner or admin to publish it. To change a template, save the new wording under another name, then have an owner or admin delete the old one.

### Share notices with phones

1. In **Screens**, as an owner or admin, choose **Add screen** and set the type to **Student phones**. Enter the school and a link name. The link name cannot be changed later.
2. Open **Link and QR code** on the new screen. Copy the link or download the QR code. To show the code on displays, upload the downloaded image to the media library.
3. When publishing an announcement or scheduling an image, PDF or video, select that school's phone screen, with or without any TVs.

Students open `/s/your-link-name`. They see that school's current notices in their phone's language, then the workspace's default language, then English. The page needs no account, so anyone with the link can read it. Leave out names and personal details. Images, PDFs and videos appear under their campaign title, so write a title that makes sense to students. PDFs are shown as page images. Pictures and PDF pages are sent as smaller copies, and tapping one opens it at full size. Videos are sent at full size, so shorter ones load faster and use less mobile data. Taking a notice down removes it from the page and turns off its file link, but a phone that already opened the file can keep its copy, as with any public page. Media needs the server's `SUPABASE_SERVICE_ROLE_KEY`. Removing the screen turns its link off. The link name stays reserved for your workspace, so you can add it back later.

### Pair a TV

1. On the TV, open `/pair` at your deployed origin in a signed-out browser with persistent cookies. Use this address as the kiosk startup URL. Locally, use [localhost:3000/pair](http://localhost:3000/pair) in a separate browser profile.
2. In Studio, as an owner or admin, go to **Screens → Manage device** beside the intended display. Enter the six digits shown on the TV within five minutes. Confirm **Pair display**.
3. The TV opens its assigned playlist automatically. Its first poll updates screen health. **Preview screen** in Studio does not mark a device online.
4. To replace a TV or clear a lost browser credential, choose **Disconnect display → Confirm disconnect**. A connected player returns to pairing on its next poll. One browser profile pairs to one screen, with one device per screen. Re-pair after clearing cookies or after one year.

If the code expires, choose **Get a new code** on the TV. After five failed attempts, wait five minutes. A display that loses its connection keeps playing its current notices, takes each one down on time and then moves on to lower-priority ones.

A paired TV also saves these notices and their files, so it can restart without a connection. This needs HTTPS (or localhost), a browser that keeps site data after a restart, and a few minutes online after pairing or publishing large files. Notices due to start later, including the next day of a repeating notice, appear only once the TV reconnects. A TV whose clock was reset by the restart shows no notices until it reconnects, because it cannot tell what has ended. Taking a notice down, or disconnecting the display in Studio, reaches an offline TV only when it reconnects.

### 6. Run a production build

See [deployment instructions](deployment.md#production) for Compose, Node.js and Vercel.

Use a Node.js host with HTTPS. Set the same variables in the host environment **before building**, with `NEXT_PUBLIC_SITE_URL` set to your deployed origin. Add that origin's `/accept-invite` and `/reset-password` URLs in Supabase Auth. Run `npm ci`, `npm run build`, then `npm start`. The build downloads Inter from Google Fonts. Rebuild after changing any `NEXT_PUBLIC_` setting.

In a fresh browser profile, check that `/studio` redirects to sign-in and a direct player URL leads to pairing, then pair a test screen.

### Coming from the old migration chain

`202607210001_initial_schema.sql` replaced a 15-file migration chain. It is a baseline for an empty database, not an in-place upgrade. For an existing installation, back up the project and test migration in a separate instance before changing any live data.

## Available commands

| Command | Purpose |
| --- | --- |
| `npm run setup:local` | Start local Supabase, provision an owner and create `.env.local` in a clean checkout |
| `npm run local:start` / `npm run local:stop` | Resume or stop the local Supabase stack |
| `npm run doctor` | Validate local or hosted configuration and connected services |
| `npm run dev` | Start the local Next.js development server |
| `npm run build` | Create a production build |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint across the repository |
| `npm run typecheck` | Run TypeScript without emitting files |
| `npm test` | Run unit tests with Node's test runner |
| `npm run test:smoke` | Check sign-in, Studio access, and the seeded player API against a running app |

Run the standard verification suite with:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

For the smoke test, start the app with the baseline migration and `supabase/seed.sql` applied, then run `npm run test:smoke` in another terminal. Set `SMOKE_BASE_URL` to test a URL other than `http://localhost:3000`.

To verify tenant isolation, run `supabase/tests/rls.sql` in the Supabase SQL editor after creating the demo owner/admin membership. The script creates a temporary cross-tenant fixture in a transaction and rolls it back.

## Main routes

| Route | Purpose |
| --- | --- |
| `/sign-in` | Invited-user sign-in or local demo entry |
| `/accept-invite` | Invited-user password setup |
| `/forgot-password` | Request a password reset email |
| `/reset-password` | Choose a new password from the emailed link |
| `/studio` | Workspace overview and recent broadcast activity |
| `/studio/campaigns` | Campaign ledger and media library |
| `/studio/campaigns/new` | Manual multilingual announcement composer |
| `/studio/campaigns/[campaignId]` | Edit and republish an existing text campaign |
| `/studio/screens` | Screen directory and rotation summaries |
| `/studio/screens/[screenId]` | Inspect and reorder a screen's assigned content |
| `/studio/users` | Invite and remove members, and manage roles |
| `/studio/settings` | Change workspace branding and defaults as an owner or admin |
| `/studio/workspaces` | Choose from the signed-in account's memberships |
| `/s/[slug]` | Public notice page for phones |
| `/s/[slug]/media/[key]` | Files from notices that are live on that page |
| `/player/[screenId]` | Full-screen display player |
| `/pair` | Register a signed-out display or reopen its assigned player |

`/studio/library` remains as a compatibility redirect to `/studio/campaigns?view=library`.

## Media constraints

- JPEG and PNG: up to 25 MB
- PDF: up to 50 MB and 30 pages
- MP4: up to 250 MB

PDFs are rendered in the uploader's browser and stored as ordered PNG pages for playback. Interactive forms, animation, audio, and embedded video are not preserved. PowerPoint ingestion is not supported.

See also: [Architecture](architecture.md) · [Contributing](../CONTRIBUTING.md) · [Security](../SECURITY.md)
