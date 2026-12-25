# CampusSign

[![CI](https://github.com/weiplanet/CampusSign/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/weiplanet/CampusSign/actions/workflows/ci.yml) [![MIT license](https://img.shields.io/badge/license-MIT-222222)](LICENSE)

**Open-source digital signage for schools and campuses.** Write a notice in several languages, review it with your team, then schedule it on the displays that need it. Each display runs in a web browser.

[Try it locally](#try-it-locally) · [Deploy](docs/deployment.md) · [Install with Supabase](docs/installation.md) · [Architecture](docs/architecture.md) · [Roadmap](ROADMAP.md) · [Contribute](CONTRIBUTING.md)

**v0.1.0 public beta preview** · [Release notes and known limitations](docs/releases/v0.1.0.md) · [Upgrading an existing installation](docs/installation.md#upgrading)

![CampusSign Studio overview showing campus displays and campaign activity](docs/images/studio-overview.png)

## From a staff notice to a school display

1. **Draft.** An editor writes the headline and body for each language. Staff supply and review the translations.
2. **Review.** An owner or admin checks the copy, target screens and schedule before publishing.
3. **Display.** Open `/pair` on the TV and enter its six-digit code in Studio. The paired browser checks for playlist changes every five seconds.

| English | French | Simplified Chinese |
| --- | --- | --- |
| ![English notice on the player](docs/images/player-en.png) | ![French notice on the player](docs/images/player-fr.png) | ![Simplified Chinese notice on the player](docs/images/player-zh-hans.png) |

<details>
<summary>See the multilingual editor, media library and screen directory</summary>

![Studio composer with language-specific copy](docs/images/studio-composer.png)

![Media library showing an image, a PDF guide and an MP4 campaign](docs/images/studio-library.png)

![Studio screen directory](docs/images/studio-screens.png)

</details>

## Try it locally

A fresh checkout runs without an account or database. With **Docker Compose**:

```sh
git clone https://github.com/weiplanet/CampusSign.git
cd CampusSign
docker compose up --build
```

Or, from the repository directory with **Node.js 24** and npm:

```sh
npm ci
npm run dev
```

Open [CampusSign](http://localhost:3000) and choose **Explore live demo**. Leave both public Supabase settings unset for this mode.

1. Select **Watch main entrance** to see English, French and Simplified Chinese notices rotate with a two-page visitor guide.
2. Back in Studio, open **Garden volunteers**, edit its headline and choose **Approve & publish**. Watch the same player tab pick up the change.
3. Explore ten sample campaigns and six simulated displays across three fictional campuses. Try scheduling a sample file in **Campaigns → Media library** or changing the order under **Screens**.

Changes are stored in a temporary browser cookie shared with the player in the same browser profile. They reset after an hour without edits, on sign-out or when you choose **Reset demo**. Use fictional data only.

## Run a connected workspace

| Goal | Start here |
| --- | --- |
| Develop with local Auth, Postgres and Storage | [Local Supabase](docs/deployment.md#local-supabase) · `npm ci` then `npm run setup:local` |
| Set up a school with Supabase Cloud | [Create the database and first owner](docs/installation.md) |
| Deploy the app | [Docker Compose, Node.js or Vercel](docs/deployment.md#production) |
| Check a configuration | [Run `npm run doctor`](docs/deployment.md#health-checks) |

## What you can manage

| Area | Capabilities |
| --- | --- |
| Campaigns | Draft multilingual notices, preview copy, set priorities, choose screens by campus or tag, schedule publication, fill quiet screens with standby notices, repeat on chosen days and hours, take down, duplicate or delete notices, and save wording as templates |
| Student phones | Give each school a link and QR code where students read its notices in their phone's language |
| Screens | Check recent connections, inspect rotations and reorder playlists |
| Media | Schedule JPEG, PNG, MP4 and static PDF pages; search by title, type or campaign; preview files, see where they are used and remove unused ones in batches |
| Team | Invite members and control who can draft, upload, publish and administer the workspace |
| Workspace | Switch schools, customize the Studio name and logo, and set the timezone and default announcement language |

**Upgrading displays?** Connected workspaces require the [pairing migration and TV setup](docs/installation.md#pair-a-tv). Studio members can preview a screen without affecting its online status. The local demo uses simulated displays. See [Security](SECURITY.md) for the access model.

## Development

CampusSign uses Next.js 16, React 19, TypeScript, Tailwind CSS, Base UI, Supabase and PDF.js. See the [architecture diagram](docs/architecture.md) for how Studio, Storage and the player fit together.

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Read the [contribution guide](CONTRIBUTING.md) for database tests, smoke checks and pull requests. [Report vulnerabilities privately](SECURITY.md#reporting-a-vulnerability).

[MIT license](LICENSE) · [Changelog](CHANGELOG.md) · [Code of conduct](CODE_OF_CONDUCT.md)
