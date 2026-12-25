# Security policy

## Reporting a vulnerability

Report privately to the [repository maintainer](https://github.com/weiplanet) using the email on their GitHub profile. Use the subject **CampusSign security report**. If GitHub offers **Security → Report a vulnerability**, you can use that private channel instead.

Include the commit or version, deployment mode, affected roles, expected and observed behavior, and minimal reproduction steps using fictional data. Omit credentials, student records and live player links. Please coordinate disclosure with the maintainer before publishing details or opening a public issue or pull request.

## Supported code

CampusSign is pre-release. Security fixes target `main`; there are no maintained release branches yet.

## Current access model

- **Studio:** Set both public Supabase variables. Missing configuration enables the local demo and bypasses Studio sign-in. The demo does not connect to your persistent workspace.
- **Workspace:** Studio checks the selected workspace against the signed-in user's memberships. Database policies scope access by membership. Only owners and admins can change workspace settings.
- **Displays:** Screen IDs alone do not authorize connected playback. A manager claims a five-minute code from a signed-out TV. A random 256-bit browser credential is kept in an HTTP-only, SameSite=Strict cookie (Secure in production); only its digest is stored in the database. Use HTTPS and a dedicated kiosk profile. Disconnect lost devices in Studio. Revocation stops new requests; it cannot erase content already downloaded by an offline device. The no-account demo uses separate fictional data.
- **Student phones:** Only owners and admins can add a phone screen or publish to it. Anyone with its link can then read those notices, plus the school's name and logo. Images, PDF pages and videos are shown under their campaign title. The server streams each file from private storage only while its notice is live on that page. The page does not expose storage locations, the titles of text campaigns, other screens, staff or record ids, and it stores nothing about the people who open it. Removing the screen turns the link off, and no other workspace can reuse its name.
- **Media:** Storage is private. Device playback and media requests check the credential and screen assignment. Studio previews require workspace membership and do not update device heartbeats. Apply the [media permissions migration](supabase/migrations/202612170003_media_approval_boundaries.sql) to protect approved assets from direct changes.
- **Credentials:** Keep the service role key server-side. It bypasses row-level security. Never put it in a `NEXT_PUBLIC_` variable, commit it or paste it into an issue. Rotate exposed credentials at the provider.
