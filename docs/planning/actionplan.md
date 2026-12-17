# CampusSign MVP Action Plan

Historical planning document. Follow the [installation guide](../installation.md) for the current release.

## 1. Objective

Build the MVP defined in `prd.md`: a multi-tenant web Studio and a browser-based kiosk player that let organizations upload content, create playlists, schedule playback, pair screens, publish emergency takeovers, operate through short network interruptions, and monitor basic screen health and playback activity.

The delivery target is a production-ready pilot rather than all v2 functionality. Multi-zone layouts, a widget marketplace, native player applications, advanced analytics, and proof-of-play exports remain outside the MVP.

## 2. Working assumptions

These assumptions let implementation begin before every product decision is finalized:

- Use a TypeScript monorepo containing the Studio, player, shared domain code, and Supabase migrations/tests.
- Follow the PRD stack: Next.js 16 App Router for Studio, React/TypeScript SPA for the player, and Supabase for Postgres, Auth, Storage, and Realtime.
- Use Supabase Cloud for the MVP backend and Vercel for the Studio and player deployments.
- Tenant creation is invitation-only for the MVP. Platform administrators create tenants and issue the initial owner invitation; tenant membership is never created through public self-service signup.
- Tenant owners and admins may invite and remove tenant members. The last active owner cannot be removed or leave until ownership is transferred.
- Use Supabase Auth as the only user authentication system for now, initially with email/password.
- Each user may belong to multiple tenants, but operates within one explicitly selected tenant at a time.
- Each screen belongs to one tenant. Screen groups also belong to one tenant and may contain many screens.
- Store schedule timestamps in UTC and evaluate recurring daily windows using a tenant-configured IANA timezone.
- A screen resolves to one active playlist at any moment. Emergency takeover wins first, followed by schedule priority, then most recently updated schedule as a deterministic tie-breaker.
- Pairing codes are short-lived and single-use. Players receive a revocable device credential after pairing; they do not receive a normal user session.
- The MVP accepts JPEG, PNG, and browser-compatible MP4 files. It validates upload type and size but does not transcode media.
- URL assets are best-effort because third-party sites may prohibit iframe embedding or require interactive authentication.
- Online status is derived from recent heartbeats rather than stored as a manually updated boolean.

Any assumption that is changed should be recorded in an architecture decision record before the affected milestone starts.

## 3. Verifiable MVP outcomes

The MVP is complete when all of the following are demonstrated in a staging environment:

1. An invited user can accept an invitation and join the intended tenant but cannot access another tenant's rows, files, or Realtime events.
2. An editor can upload supported media, create an ordered playlist, and preview it.
3. An administrator can create a screen, pair a fresh player with a one-time code, and revoke or re-pair it.
4. A playlist can be assigned to a screen or group using a dated or daily recurring schedule.
5. Schedule resolution is deterministic, including overlaps and emergency takeovers.
6. A paired player receives configuration, downloads assets, plays them full-screen, reports heartbeats, and reacts to published changes.
7. After assets are cached, the player continues the last-known playlist while disconnected and reconciles after reconnecting.
8. Studio shows screen health and basic playback/uptime reports.
9. CI blocks merges on formatting, lint, type, unit, integration, RLS, and critical end-to-end test failures.
10. The pilot runbook covers setup, deployment, pairing, recovery, credential revocation, and incident rollback.

## 4. Proposed repository structure

```text
apps/
  studio/                 Next.js Studio
  player/                 Browser kiosk SPA
packages/
  domain/                 Shared types, schemas, and schedule rules
  ui/                     Shared UI primitives where genuinely reusable
  config/                 Shared lint and TypeScript configuration
supabase/
  migrations/             Versioned schema, functions, triggers, and RLS
  seed.sql                 Local development data
  tests/                   Database and RLS tests
docs/
  adr/                     Architecture decisions
  runbooks/                Operations and support procedures
```

Keep business rules in small shared modules only when both apps use them. Do not introduce additional services until a measured constraint requires one.

## 5. Core data model

Confirm the model during Milestone 1, then create migrations rather than editing production state manually.

| Area | Tables / records | Important constraints and indexes |
|---|---|---|
| Tenancy | `tenants`, `tenant_invitations`, `tenant_memberships` | Expiring single-use invitation; unique `(tenant_id, user_id)`; role check constraint; membership indexes by user and tenant |
| Screens | `screens`, `screen_groups`, `screen_group_members` | Tenant-scoped foreign keys; unique group membership; index heartbeat and tenant filters |
| Pairing | `pairing_sessions`, `screen_credentials` | Hashed code/token material; expiry, use, revocation timestamps; never store raw secrets |
| Content | `assets`, storage objects | Tenant-scoped storage path; type, duration, metadata, status; index tags only if search needs it |
| Playlists | `playlists`, `playlist_items` | Ordered position unique within playlist; tenant consistency enforced |
| Scheduling | `schedules`, `schedule_targets` | Target is screen or group; UTC boundaries, local daily times, timezone, priority, takeover flag |
| Configuration | `screen_config_versions` or equivalent publish record | Monotonic version per screen so player updates are idempotent and observable |
| Monitoring | `screen_heartbeats`, `playback_events` | Time-series indexes on `(screen_id, occurred_at)`; retention policy required before pilot |
| Audit | `audit_events` | Actor, tenant, action, target, timestamp, safe structured metadata |

Database functions should handle security-sensitive or atomic operations: accepting an invitation, redeeming a pairing code, resolving/publishing screen configuration, starting/stopping a takeover, and writing device events. All tenant tables must have RLS enabled with positive and negative isolation tests.

## 6. Delivery plan

### Milestone 0 — Decisions and engineering baseline

**Goal:** Create a reproducible development foundation and close choices that affect the data model.

Tasks:

- Resolve the decision gates in section 9, especially player hardware, tenant onboarding, timezone behavior, and media limits.
- Initialize Git and the TypeScript monorepo; pin supported Node and package-manager versions.
- Scaffold `apps/studio`, `apps/player`, shared packages, and local Supabase configuration.
- Add environment validation and checked-in `.env.example` files without secrets.
- Establish formatting, linting, type checking, test runners, and CI.
- Define staging and production environments, secret ownership, migration promotion, and rollback policy.
- Add ADRs for authentication/device identity, schedule resolution, and offline caching.

Exit criteria:

- A clean checkout can install, start Supabase, run both apps, and execute all checks using documented commands.
- CI runs the same checks and has no dependence on developer-local secrets.
- Product decisions needed for Milestone 1 are recorded.

### Milestone 1 — Tenancy, authentication, and authorization

**Goal:** Establish tenant isolation before feature tables accumulate.

Tasks:

- Create tenant, invitation, membership, role, profile, and audit migrations.
- Implement email/password authentication using Supabase Auth. Do not add another identity provider or authentication abstraction.
- Implement platform-admin tenant creation, expiring invitation issuance/acceptance, invited-user onboarding, tenant selection, sign-out, and protected Studio routes. Do not expose public tenant creation.
- Allow tenant owners and admins to issue/revoke invitations and remove members. Enforce last-owner protection atomically in the database.
- Define a server-side authorization layer for `owner`, `admin`, `editor`, and `viewer`; do not rely on hidden UI controls for security.
- Add RLS and Storage policy test helpers, including malicious cross-tenant access cases.
- Build the minimal Studio shell and tenant/member settings screens.

Exit criteria:

- Every role's allowed and denied actions are covered by tests.
- Users with multiple memberships can switch tenant context without data leakage.
- Cross-tenant database, Storage, and Realtime access attempts fail in automated tests.

### Milestone 2 — Screens, pairing, and health

**Goal:** Securely connect a physical browser player to a tenant-owned screen.

Tasks:

- Add screens, groups, group memberships, pairing sessions, device credentials, and heartbeat schema.
- Build Studio CRUD for screens and groups, including location and tags.
- Implement player-generated pairing sessions with short expiry and one-time redemption.
- Implement Studio pairing confirmation and atomic credential issuance.
- Store the player credential using the safest persistent browser storage supported by the chosen kiosk platform; document device reset behavior.
- Add credential rotation/revocation, unpairing, and re-pairing.
- Send rate-limited heartbeats with app version, connectivity, current config version, and sanitized error summary.
- Derive online/degraded/offline state from configurable heartbeat thresholds and display it in Studio.

Exit criteria:

- A new player can pair, reconnect after restart, send heartbeats, and be revoked.
- Expired, reused, guessed, cross-tenant, and revoked credentials are rejected.
- Studio health status changes within the agreed heartbeat service-level window.

### Milestone 3 — Content library and playlists

**Goal:** Let editors build a playable single-zone content sequence.

Tasks:

- Create assets, playlists, and ordered playlist item migrations and policies.
- Define MIME, extension, file-size, duration, and tenant quota validation.
- Implement direct-to-Supabase Storage uploads using tenant-scoped object paths.
- Build asset listing, filtering, metadata editing, preview, and deletion behavior.
- Generate image previews; use video metadata/posters available without introducing a transcoding service.
- Treat URL assets as untrusted input; validate protocols and show a clear non-embeddable/auth-required state.
- Build playlist create/edit/duplicate/delete flows with accessible reordering and duration editing.
- Build an approximate playlist preview using the same ordering and duration rules as the player.
- Define safe deletion semantics for assets referenced by active playlists.

Exit criteria:

- Supported files upload, preview, and play; unsupported or oversized files fail with actionable messages.
- Editors can reorder and time items; viewers cannot mutate them.
- Deleting or archiving referenced assets cannot silently break a published playlist.

### Milestone 4 — Scheduling and deterministic publishing

**Goal:** Resolve content for each screen consistently and publish versioned configuration.

Tasks:

- Create schedules, targets, recurrence fields, priorities, and configuration version schema.
- Write a pure schedule resolution specification covering timezone, daylight-saving transitions, inclusive/exclusive boundaries, group overlap, disabled records, and tie-breaks.
- Implement and unit-test the resolver against a clock-controlled test matrix.
- Build Studio assignment UI for individual screens and groups.
- Detect overlapping schedules and show which playlist will win rather than silently rejecting valid overlaps.
- Implement emergency takeover creation, confirmation, expiry, manual cancellation, audit logging, and role restriction.
- Publish immutable/versioned screen configuration only after validating that referenced assets are available.

Exit criteria:

- Schedule tests cover normal, boundary, overlap, DST, priority, group, and takeover cases.
- Studio can explain the currently effective playlist and the reason it won.
- A takeover becomes the effective configuration for selected screens and reliably restores normal scheduling when ended.

### Milestone 5 — Player playback and offline operation

**Goal:** Deliver reliable full-screen playback on the agreed pilot hardware.

Tasks:

- Implement device authentication, initial configuration fetch, schema validation, and version checks.
- Implement image, MP4, and URL renderers behind a small common playback contract.
- Implement timers, preload behavior, simple fade transitions, video-ended handling, and recovery from an individual bad item.
- Cache versioned configuration and media using Cache API/IndexedDB, with integrity checks and explicit storage limits.
- Download a complete new configuration before activating it; keep the previous known-good version for rollback.
- Define cache eviction and behavior when storage is full or a playlist exceeds available capacity.
- Continue last-known playback offline, queue bounded telemetry, and reconcile after reconnection.
- Add a kiosk diagnostics view activated by a local gesture/key sequence without exposing secrets.
- Prevent screen burn/stall where feasible by detecting playback progress and reloading safely after unrecoverable faults.

Exit criteria:

- The agreed hardware test matrix plays each supported asset type smoothly for an extended soak test.
- Network loss during download or playback does not replace known-good configuration with a partial version.
- A cached playlist survives browser/player restart and the agreed offline test duration.

### Milestone 6 — Realtime updates, telemetry, and reports

**Goal:** Propagate changes quickly and provide operational visibility without excessive event load.

Tasks:

- Subscribe each player only to its screen-specific configuration signal; refetch authoritative configuration when notified.
- Make reconnect and duplicate Realtime events idempotent using configuration versions.
- Update Studio health views from scoped events, with a fallback refresh path.
- Record bounded playback start/end/error events with idempotency keys and batch/retry behavior.
- Define heartbeat and playback-event retention, aggregation, deletion, and cost limits.
- Build MVP uptime and total-play-time tables/charts with clearly documented calculation rules.
- Add structured logs and operational alerts for pairing failures, elevated offline rates, publish failures, and player errors.

Exit criteria:

- Published changes reach connected pilot players within the agreed latency target.
- Reconnects, duplicate notifications, and out-of-order events do not regress configuration.
- Reports reconcile against controlled playback and heartbeat fixtures.

### Milestone 7 — Hardening, pilot, and launch

**Goal:** Validate security, reliability, usability, and operations before production rollout.

Tasks:

- Run full RLS/Storage/Realtime isolation tests and a focused security review of pairing and URL rendering.
- Run load tests representing at least 100 tenants and 1,000 screens for heartbeats, configuration refresh, and telemetry ingestion.
- Measure Studio page performance and player transition behavior against PRD targets.
- Run browser/hardware compatibility tests, long-running playback soak tests, offline/reconnect tests, and forced-upgrade tests.
- Test backup/restore, database migration rollback, player credential revocation, and takeover recovery.
- Complete accessibility and core onboarding usability checks; measure time to first screen and time to publish.
- Write support and incident runbooks and define dashboards/alerts with named owners.
- Pilot with a small, representative tenant set before wider enablement; record defects and go/no-go evidence.

Exit criteria:

- No open critical security, tenant-isolation, data-loss, or playback-continuity defects.
- Load and soak results meet the agreed thresholds or have approved mitigations.
- Pilot users meet the PRD onboarding/publishing targets in observed tests.
- Production launch and rollback checklists have owners and sign-off.

## 7. Cross-cutting test strategy

- **Domain unit tests:** role matrix, schedule resolver, config validation, playlist timing, cache state transitions.
- **Database tests:** migrations, constraints, tenant-consistent foreign keys, database functions, and every RLS policy.
- **Integration tests:** Auth-to-membership flow, Storage policies, pairing redemption, publish/config fetch, Realtime notification/refetch, telemetry retry.
- **End-to-end Studio tests:** onboarding, tenant switch, upload, playlist editing, screen pairing, scheduling, takeover, health, and reports.
- **Player tests:** fake clock playback, media failures, offline startup, interrupted download, cache eviction, reconnect, duplicate/out-of-order updates.
- **Security tests:** cross-tenant reads/writes, role escalation, secret leakage, pairing brute force/rate limits, revoked devices, unsafe URLs, file spoofing.
- **Performance tests:** Studio web vitals, publish latency, concurrent heartbeats, event ingestion, report queries, and extended media playback.

Use deterministic fixtures and a disposable local/staging Supabase environment. Production migrations must be exercised on a production-like copy before promotion.

## 8. Suggested work sequence and dependency rule

The critical path is:

```text
Baseline -> Tenant security -> Device identity -> Content/Playlists
         -> Scheduling/Publishing -> Player/offline -> Realtime/Reports -> Pilot
```

UI work may proceed in parallel with schema and policy work only after shared contracts and acceptance tests are agreed. Do not build reports before event definitions and retention rules are stable, and do not optimize Realtime delivery before authoritative configuration fetch and versioning work correctly.

For planning purposes, treat each milestone as a releaseable vertical slice. Estimate it only after the decision gates are answered and tickets are split into units that one engineer can complete and verify independently. Avoid calendar commitments based solely on this PRD.

## 9. Product decisions

### Confirmed for MVP

1. **Tenant onboarding:** invitation-only. Platform administrators create tenants and invite the initial owner.
2. **Authentication:** Supabase Auth is the only authentication system for now, using email/password. No external identity provider or SSO integration is in scope.
3. **Backend deployment:** Supabase Cloud (`supabase.com`).
4. **Application deployment:** Vercel for the MVP. A later production move to Azure Static Web Apps remains an option and must receive a compatibility/deployment design review before migration.

5. **Membership lifecycle:** tenant owners and admins may invite and remove members. The last active owner cannot leave or be removed until another active owner exists.

### Blocking before player and scheduling work

6. **Pilot hardware matrix:** exact operating systems, browser versions, device models, resolution/orientation, and whether remote browser restarts are available.
7. **Timezone ownership:** one timezone per tenant, one per screen, or one per schedule?
8. **Overlap policy:** confirm the proposed order: active takeover, numeric priority, then most recently updated schedule.
9. **Takeover safety:** which roles may start one, must it expire automatically, and is a second-person confirmation required?
10. **Media limits:** maximum file size, tenant storage quota, accepted MP4 codecs, and expected offline duration.
11. **URL content:** are authenticated dashboards required in MVP, and if so, how will player credentials/cookies be provisioned securely?

### Blocking before reporting and launch

12. **Telemetry retention:** how long to retain raw heartbeats and playback events?
13. **Uptime definition:** expected heartbeat interval, offline threshold, business-hour calculation, and maintenance exclusions.
14. **Privacy/compliance:** required data region, deletion period, audit history, and regulatory obligations.
15. **Pilot scope:** number of tenants/screens, target date, named support owner, and measurable go/no-go thresholds.

## 10. Immediate next actions

1. Product owner identifies owners and target dates for the remaining player, scheduling, reporting, and launch decisions.
2. Engineering records the selected architecture and schedule semantics in ADRs.
3. Engineering initializes the repository and CI from Milestone 0.
4. Database/security work starts with tenancy, role tests, and RLS before feature UI.
5. Product and engineering select pilot hardware early and run a media/offline proof of concept before committing to player estimates.
6. Convert each milestone into implementation tickets containing requirement IDs, dependencies, acceptance criteria, test expectations, and rollout/rollback notes.

## 11. Definition of done for every ticket

A ticket is done only when:

- Its acceptance criteria are demonstrably met.
- Authorization and tenant isolation are considered and tested where relevant.
- Types, migrations, policies, tests, and documentation change together where required.
- Error and empty states are usable and observable.
- Relevant automated checks pass in CI.
- Deployment and rollback implications are documented for stateful changes.
- No unrelated refactoring is included.
