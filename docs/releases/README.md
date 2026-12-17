# Publishing the public beta

Use [the v0.1.0 notes](v0.1.0.md) as the GitHub release body. The package version is already `0.1.0`. The release tag should point to the reviewed, green commit on `main`.

## Repository presentation

- **Description:** Open-source digital signage for schools. Review multilingual notices, schedule media and manage paired displays from a browser.
- **Topics:** `digital-signage`, `education`, `self-hosted`, `school`, `multilingual`, `kiosk`, `nextjs`, `supabase`, `typescript`
- **Social preview:** Upload [github-preview.png](../images/github-preview.png) under repository **Settings → General → Social preview**.
- **Homepage:** Only link a demo deployment that reports `{"ok":true,"mode":"demo"}` at `/api/health`. Keep school workspaces separate.

## Release checks

1. Review the repository's visible history, author emails, pull requests, issues and workflow logs before changing visibility. Automated source scans do not cover all of these.
2. Verify the [upgrade path](../installation.md#upgrading) on a test workspace. Upload a new PDF as an editor, schedule it as a manager and check its pages on a paired display.
3. From a fresh checkout run `docker compose up --build -d --wait` and follow the [demo walkthrough](../../README.md#try-it-locally). Confirm `main` CI passed for the release commit.
4. After approval, enable public access and private vulnerability reporting. Confirm that links and issue forms work while signed out. Create `v0.1.0` from the verified commit, select **Set as a pre-release**, and publish the notes.
