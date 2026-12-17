# Changelog

## v0.1.0 — Public beta candidate

See [beta release notes](docs/releases/v0.1.0.md) for installation, upgrade and testing guidance.

### Added

- Docker Compose quick start, local Supabase provisioning, configuration doctor and `/api/health`. See [deployment](docs/deployment.md).
- Six-digit display pairing and remote disconnection. **Breaking change:** [apply the pairing migration and re-pair each TV](docs/installation.md). Studio previews no longer update screen health.

- Membership-based workspace selection, organization name and logo, timezone and default language settings. Existing installations need the [workspace settings migration](supabase/migrations/202612170001_workspace_settings.sql).
- Interactive demo with six simulated screens, multilingual playback, sample media and temporary per-browser changes.

- Media cleanup: see campaign usage and estimated storage, filter unused files and confirm bulk deletion as an owner or admin.
- Public home page with links to Studio, Screens and the Library.
- A local demo quick start, Supabase installation guide, community policies and automated pull request checks.

### Changed

- Sign-in and display labels for smaller screens and more readable stored values.

### Security

- [Media approval permissions](supabase/migrations/202612170003_media_approval_boundaries.sql) restrict direct updates to scheduled media, PDF pages and workspace assignments. Apply this migration even if screen pairing is already installed.
- Invitation emails require a configured site origin. Browser responses block framing and suppress referrer URLs.
