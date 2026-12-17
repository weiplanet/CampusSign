# Contributing to CampusSign

Start with the [local demo](README.md#try-it-locally). A useful first contribution might be a clearer setup step, a reproducible player bug or a test for a schedule that crosses a daylight-saving change.

## Propose a change

Search [existing issues](https://github.com/weiplanet/CampusSign/issues) first. For larger changes, open a feature request describing who needs it and how it would work in a school. Check the [roadmap](ROADMAP.md) for priorities.

Use fictional names and sample data. Remove student details, real display URLs, email addresses and credentials from screenshots, logs and fixtures. Follow the [code of conduct](CODE_OF_CONDUCT.md) and [private security reporting process](SECURITY.md).

## Work locally

1. Fork the repository and clone your fork. Use Node.js 24 and `npm ci`.
2. Branch from current `main`, for example `git switch -c fix/schedule-preview`.
3. Run `npm run dev` for the demo. For persistent workflows, use [local Supabase](docs/deployment.md#local-supabase) with Docker and `npm run setup:local`.
4. Keep changes focused. Follow the existing TypeScript patterns in `src/lib` for domain logic, `src/components` for UI and `src/app` for pages and routes.
5. Add regression coverage in `tests/` for behavior changes. Node runs TypeScript directly; use explicit `.ts` extensions for runtime imports in tests.

## Verify your change

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

The build needs network access for Google Fonts. For changes to playback, authentication or the database, also check the configured app:

- Before configuring Supabase, run `npm run test:demo` against the running demo to check publishing, playback, scheduling, ordering and browser isolation.

- Start the seeded app, then run `npm run test:smoke` in another terminal. Set `SMOKE_BASE_URL` to override `http://localhost:3000`.
- For schema changes, add a dated migration in `supabase/migrations/` and test from a fresh database. Include upgrade instructions for existing installations.
- For permissions, run [the transactional RLS tests](supabase/tests/rls.sql) with a seeded owner. Extend the tests for new access rules.

CI uses an isolated Supabase instance on the runner. Contributors don't need to provide project credentials.

## Submit a pull request

Explain the user-visible change, link the issue, and list checks you ran or couldn't run. Include before/after screenshots for UI changes, and migration or rollback notes when relevant. Update the affected docs. Contributions are licensed under the project's [MIT license](LICENSE).
