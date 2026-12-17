# Internal Digital Signage Platform – Product Requirements Document (PRD)

Historical planning document. For current capabilities see the [README](../../README.md) and [roadmap](../../ROADMAP.md).

## 1. Product overview

An internal digital signage SaaS platform that lets organizations manage and display content on any TV or screen using a central web "Studio" plus lightweight player apps.

The system targets both:
- **Internal communications**: company TV dashboards, announcements, KPIs, incident boards.
- **External displays**: retail promotions, restaurant menus, lobby displays.

Core building blocks:
- Multi-tenant Studio/admin UI built with **Next.js 16 (App Router)**.[web:49][web:51]
- Backend services provided primarily by **Supabase** (Postgres, Auth, Storage, Realtime).[web:17][web:23][web:27]
- HTML5/JS player app running on commodity hardware in kiosk mode.

This PRD is intentionally structured so an AI agent can later generate detailed engineering plans, tickets, and milestones from each requirement section.

---

## 2. Goals & success metrics

### 2.1 Business goals

- Enable organizations to control all screens from a single cloud dashboard.
- Reduce friction for non-technical users to create, schedule, and publish content.
- Provide internal comms and retail teams with a reliable way to display live data (dashboards, metrics) and static content (images, menus, promos).

### 2.2 Success metrics (v1–v2)

- Time to first screen: < 15 minutes from sign-up to first paired screen showing content.
- Time to publish new campaign: < 10 minutes from content upload to live playback on target screens.
- Screen uptime: > 99% of registered screens reporting heartbeats during business hours.
- Support at least 100 tenants and 1,000 screens on the initial architecture without major changes.

---

## 3. Target users & use cases

### 3.1 Primary user personas

- **Internal Comms Manager** (HR/comms): manages announcements and company-wide updates.
- **Operations Lead**: manages dashboards (KPIs, monitoring, incident status) on office/warehouse screens.
- **Retail/Marketing Manager**: manages campaigns and promotions in stores.
- **Restaurant Owner/Manager**: manages menus and specials on digital menu boards.
- **IT / Platform Admin**: manages tenants, SSO, roles, compliance.

### 3.2 Core use cases (MVP)

- Create simple playlists of images/videos and assign to screens.
- Display a live dashboard (e.g., Power BI, Grafana) on office screens.
- Schedule different playlists for different times of day (morning dashboard, lunchtime menus, evening promos).
- Trigger emergency messages that override normal content on specific screens.
- Monitor screen health (online/offline, last heartbeat).

### 3.3 Future use cases (post-MVP)

- Multi-zone layouts with different content in each zone.
- App/widgets marketplace (weather, news, social feeds, calendars).
- Automated rules (if metric threshold breached, show alert content).
- Proof-of-play reports for advertising partners.

---

## 4. Scope

### 4.1 In scope (MVP)

- Multi-tenant cloud Studio.
- Screen registration & pairing.
- Simple content library (images, videos, URLs).
- Single-zone playlists and basic scheduling.
- Web-based player app (SPA) for kiosk mode.
- Basic health monitoring and playback logging.

### 4.2 Out of scope (MVP)

- Native Android TV / Fire TV / Windows apps.
- Complex video transcoding pipelines (beyond simple server-side or client-side encoding).
- Fully featured marketplace for third-party widgets.
- Advanced analytics dashboards (only basic reports in MVP).

---

## 5. Functional requirements

Each requirement is labeled for future conversion into tasks.

### 5.1 Tenants & user management (FR-T)

**FR-T1** – Tenant creation
- The system must support multiple organizations (tenants) with isolated data.
- Tenants can be created by platform admins or via self-serve signup.

**FR-T2** – User accounts & roles
- Users authenticate via Supabase Auth (email/password + OAuth providers).[web:19][web:27]
- Users belong to one or more tenants with a role: `owner`, `admin`, `editor`, `viewer`.
- Roles define permissions: owners/admins can manage settings, editors manage content, viewers have read-only Studio access.

**FR-T3** – Multi-tenant isolation
- Every domain object (screens, playlists, content, schedules) is associated with a `tenant_id`.
- Row Level Security (RLS) policies in Supabase must ensure users only access rows for tenants they belong to.[web:32][web:39][web:43]

### 5.2 Screen & device management (FR-S)

**FR-S1** – Screen registration
- Users can create screen records with metadata: name, location, tags (e.g., "Office", "Lobby", "Kitchen").

**FR-S2** – Screen pairing flow
- When a new player app starts, it shows a pairing code.
- Studio users enter this code to link the physical player to the screen record.
- After pairing, the player receives a secure token and `screen_id` for subsequent communication.

**FR-S3** – Screen groups
- Users can create screen groups (e.g., "HQ", "West Coast", "Store #123").
- Schedules and playlists can target individual screens or screen groups.

**FR-S4** – Health monitoring
- Players periodically send heartbeats indicating online status and app version.
- Studio displays last heartbeat time and online/offline indicator for each screen.

### 5.3 Content library (FR-C)

**FR-C1** – Asset types
- Supported content types for MVP: images (JPEG/PNG), videos (MP4), and URLs (for live web pages or dashboards).

**FR-C2** – Upload & storage
- Users upload assets via Studio.
- Assets are stored in Supabase Storage with tenant-scoped buckets or paths.[web:23][web:27]

**FR-C3** – Asset metadata
- Each asset has: title, description, type, tags, duration default (for playlist playback), and tenant_id.

**FR-C4** – Preview
- Studio provides thumbnails or simple previews for images and videos.
- URL content can be previewed via iframe or placeholder.

### 5.4 Layouts & zones (FR-L)

(MVP: single-zone layouts. Multi-zone planned for v2.)

**FR-L1 (MVP)** – Single-zone layout
- All content is full-screen for MVP.

**FR-L2 (v2)** – Layout definitions
- Users can define layouts as sets of named zones with positions and sizes.

**FR-L3 (v2)** – Zone assignments
- Playlists can assign different content streams to different zones.

### 5.5 Playlists (FR-P)

**FR-P1** – Playlist creation
- Users can create playlists as ordered sequences of content items.
- Each item has a duration (seconds) and optional start/end dates.

**FR-P2** – Playlist editing
- Users can reorder items, change durations, add/remove assets via drag-and-drop UI.

**FR-P3** – Playlist preview
- Studio can simulate playlist playback with approximate timing.

### 5.6 Scheduling (FR-Sc)

**FR-Sc1** – Assigning playlists
- Users can assign playlists to screens or screen groups with time windows.

**FR-Sc2** – Basic time-based scheduling (MVP)
- Schedules support:
  - Start/end datetime.
  - Daily recurrence (e.g., every day 09:00–17:00).
- If multiple schedules overlap, priority rules determine which playlist wins.

**FR-Sc3** – Emergency overrides
- Users can trigger a high-priority schedule ("takeover") that immediately overrides normal playback for selected screens.

### 5.7 Player app (FR-PL)

**FR-PL1** – Authentication & configuration
- Player authenticates with Supabase and retrieves its `screen_id` and current playlist configuration.

**FR-PL2** – Playback engine
- Player renders full-screen assets according to playlist order and durations.
- Player handles transitions between items smoothly (e.g., simple fade).

**FR-PL3** – Offline behavior
- Player caches assets locally (browser Cache API / IndexedDB).
- If the network is unavailable, player continues to play last-known playlist.

**FR-PL4** – Heartbeats & status
- Player sends periodic status updates (including errors) to the backend.

### 5.8 Realtime updates (FR-R)

**FR-R1** – Live configuration updates
- Players subscribe to a Supabase Realtime channel or table changes relevant to their tenant/screen.[web:16][web:24][web:27][web:30]
- When playlists or schedules change, players receive triggers and reload their configuration without polling.

**FR-R2** – Screen presence in Studio
- Studio subscribes to Realtime updates on screen records to show live online/offline status.

### 5.9 Analytics & reporting (FR-A)

**FR-A1** – Playback logging
- Player logs events when content starts/ends (screen_id, content_item_id, timestamps).

**FR-A2** – Basic reports (MVP)
- Studio shows simple tables/charts per tenant:
  - Total play time per asset.
  - Screen uptime (percentage of time with recent heartbeats).

**FR-A3 (v2)** – Proof-of-play
- Exportable CSV reports with play history per asset and screen.

---

## 6. Non-functional requirements (NFR)

### 6.1 Performance

- Studio pages (tenant dashboards) should load initial content in < 2s on typical corporate networks.
- Player must not stutter on basic playlists; transitions between items should be smooth.
- System should support at least 1,000 screens and 100 tenants without major degradation.

Next.js 16.2 introduces significant dev and runtime performance improvements that should be leveraged (Turbopack, improved caching APIs).[web:51][web:53][web:55]

### 6.2 Availability & reliability

- Back-end and Studio should aim for high availability (>= 99.5% uptime in early stages).
- Player must handle network interruptions gracefully and rely on cached playlists.

### 6.3 Security & compliance

- All communication between Studio, players, and Supabase must use HTTPS.
- Supabase RLS must be enabled and thoroughly tested to prevent cross-tenant data leaks.[web:32][web:39][web:41]
- Access to Storage and Realtime channels must be restricted per tenant/user.[web:23][web:27]

### 6.4 Maintainability

- Codebase should be modular: clear separation between Studio UI, player app, and shared domain models.
- Use TypeScript throughout for type safety.

### 6.5 Scalability

- Database schema and indexes must be designed to handle growth in tenants, screens, and events.
- Realtime subscriptions should be scoped carefully to avoid unnecessary load.

---

## 7. Tech stack & architecture (high level)

### 7.1 Frontend (Studio)

- Framework: **Next.js 16 (App Router)** with React Server Components, Server Actions, and PPR for selected pages.[web:51][web:53][web:55]
- Language: TypeScript.
- Styling: Tailwind CSS or similar utility-first framework.

### 7.2 Backend & data

- Supabase:
  - Postgres for multi-tenant data.
  - Row Level Security for authorization.
  - Auth (email/password + OAuth providers).
  - Storage for media assets.
  - Realtime for configuration and presence updates.[web:17][web:21][web:27][web:39]

### 7.3 Player app

- Web SPA (React/TS) deployed behind CDN.
- Runs in kiosk mode on supported browsers (Chrome, Edge) on commodity hardware.
- Communicates with Supabase via JS client (auth, Realtime, Storage).

### 7.4 Hosting & DevOps

- Studio hosted on Vercel or Azure App Service with Node 20 runtime.[web:51]
- Supabase project as primary backend.
- CI/CD pipeline for Studio and player with linting, tests, and type-checking.

---

## 8. Roadmap & milestones (high level)

**M1 – Foundations (schema & auth)**
- Set up Supabase project, core tables, and RLS.
- Implement tenant + user model and basic Studio shell.

**M2 – Screens & basic content**
- Screen registration, pairing, health monitoring.
- Content library with uploads and simple playlists.

**M3 – Scheduling & player MVP**
- Time-based scheduling model.
- Web player app with full-screen playback and heartbeats.

**M4 – Realtime & analytics**
- Realtime updates to players and Studio.
- Basic playback logging and reports.

**M5 – Layouts & integrations (v2)**
- Multi-zone layouts.
- First external integrations (e.g., dashboards, Slack/Teams feeds).

---

## 9. Risks & open questions

- **Player diversity**: How many hardware/OS combinations must be supported in early stages?
- **Video load**: Will tenants require heavy video usage that necessitates dedicated transcoding and streaming services?
- **SSO & enterprise features**: At what stage should SSO (SAML/OIDC) and more advanced RBAC be introduced?
- **Scale requirements**: When do we expect to exceed what a single Supabase project comfortably supports (e.g., > 10k screens, > 1M events/day)?[web:42][web:43]

These questions can be used by an AI agent later to propose architecture evolutions and risk mitigation strategies.
