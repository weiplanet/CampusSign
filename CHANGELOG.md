# Changelog

## v0.1.0 — Public beta candidate

See [beta release notes](docs/releases/v0.1.0.md) for installation, upgrade and testing guidance.

### Added

- Docker Compose quick start, local Supabase provisioning, configuration doctor and `/api/health`. See [deployment](docs/deployment.md).
- Six-digit display pairing and remote disconnection. **Breaking change:** [apply the pairing migration and re-pair each TV](docs/installation.md). Studio previews no longer update screen health.

- Membership-based workspace selection, organization name and logo, timezone and default language settings. Existing installations need the [workspace settings migration](supabase/migrations/202612170001_workspace_settings.sql).
- Interactive demo with six simulated screens, multilingual playback, sample media and temporary per-browser changes.

- Media cleanup: see campaign usage and estimated storage, filter unused files and confirm bulk deletion as an owner or admin.
- Take down, delete and duplicate announcements. Media campaigns can be taken down and deleted. Taking down and deleting need owner or admin access.
- Remove members and screens as an owner or admin. Removing members needs the [member removal migration](supabase/migrations/202612240001_member_removal.sql).
- Reset a forgotten password by email. Existing installations must allow `/reset-password` as a redirect URL in Supabase Auth.
- Student phones: add a phone screen for a school and share its link or QR code. Students read the notices published to it in their phone's language, and see images, PDFs and videos, without an app or account. Pictures are sent as smaller copies to save mobile data. Needs the [phone notices](supabase/migrations/202612240002_phone_notices.sql), [reserved phone links](supabase/migrations/202612240003_reserve_phone_links.sql) and [phone media](supabase/migrations/202612240004_phone_media.sql) migrations.
- Media library search by file title or campaign, a file type filter, and a preview that plays videos, pages through PDFs and lists the campaigns using a file.
- Offline TVs: a paired TV keeps its current notices and files, so it can restart without a connection and still take each notice down on time. While offline it moves on to lower-priority and standby notices when the current ones end. Needs HTTPS and the [offline fallback migration](supabase/migrations/202612240009_offline_fallback.sql).
- Standby notices: give an announcement or media campaign the Standby priority to show it only while a screen or phone page has nothing else. Needs the [standby notices migration](supabase/migrations/202612240008_standby_notices.sql).
- Screen groups: choose every TV, or all TVs that share a campus or tag, in one click when targeting announcements and media. Student phone pages are public, so they are chosen separately.
- Recurring notices: show an announcement or media campaign only on chosen weekdays and hours, such as Monday mornings, between its start and end. Needs the [recurring notices migration](supabase/migrations/202612240006_recurring_notices.sql).
- Notice templates: save an announcement's wording, priority and display time, and start new announcements from it. Needs the [notice templates migration](supabase/migrations/202612240005_notice_templates.sql).
- Public home page with links to Studio, Screens and the Library.
- A local demo quick start, Supabase installation guide, community policies and automated pull request checks.

### Changed

- Sign-in and display labels for smaller screens and more readable stored values.
- Studio warns before publishing or scheduling anything whose end time has passed.

### Fixed

- Invitation links open the password form. They were always reported as invalid or expired.
- The sign-in page opens after an account is deleted or its session is ended elsewhere. The browser used to stop with a redirect error until the old session expired.
- Newly invited people appear in the Users list without reloading the page.
- Long notices shrink to fit the display instead of running off the top and bottom. The Studio preview does the same.
- The display clock shows the display's local time and keeps running when the slide does not change.
- A display that loses its connection removes each notice when it ends, including the daily hours of a recurring notice. It used to keep showing the last one. Needs the [offline expiry migration](supabase/migrations/202612240007_offline_expiry.sql) for recurring notices, and each TV reloaded once.
- Arabic copy reads right to left, and each slide carries its language so Chinese and Japanese use the right character shapes.

### Security

- [Media approval permissions](supabase/migrations/202612170003_media_approval_boundaries.sql) restrict direct updates to scheduled media, PDF pages and workspace assignments. Apply this migration even if screen pairing is already installed.
- Invitation emails require a configured site origin. Browser responses block framing and suppress referrer URLs.
