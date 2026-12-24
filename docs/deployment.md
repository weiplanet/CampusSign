# Run and deploy CampusSign

Choose one path. The Docker demo needs no account. Local Supabase gives developers a separate, persistent workspace. For a school deployment, connect a production instance of CampusSign to a dedicated Supabase project.

## Docker demo

Install Docker with Compose v2 or newer, then run from a fresh checkout:

```sh
docker compose up --build -d --wait
```

Open [localhost:3000](http://localhost:3000). The image includes sample media. Compose binds the app to the host's loopback interface. If the port is occupied, set `CAMPUSSIGN_PORT=3023` in your shell and open port 3023 instead. Use `docker compose logs -f campussign` for logs and `docker compose down` to stop.

Compose reads `.env` and exported shell variables by default, **not** Next.js's `.env.local`. Leave the Supabase variables unset for a demo. The [health endpoint](http://localhost:3000/api/health) should report `{"ok":true,"mode":"demo"}`.

## Local Supabase

Use Node.js 24, npm and a running Docker engine. Use a clean checkout with no `.env` or `.env.local` and no exported Supabase settings. Keep port 3000 free for the app. The setup script uses a pinned Supabase CLI via `npx`; a cloud account and `supabase login` are unnecessary.

```sh
npm ci
npm run setup:local
npm run doctor
npm run dev
```

On first start, the CLI downloads service images, runs the SQL migrations and loads the sample workspace and three screens. Setup creates a local owner, prints a generated password once and writes local connection details to the ignored `.env.local`. Save the password. Setup refuses to replace existing environment files.

1. Open [Sign in](http://localhost:3000/sign-in) using the printed credentials.
2. Open **Settings** to rename the sample workspace. Create a notice and assign it to the main entrance.
3. Open [Pair a display](http://localhost:3000/pair) in a separate browser profile. In Studio, go to **Screens → Manage device** and enter the code.
4. Run `npm run test:smoke` in another terminal for a connected-mode check.

Local Supabase Studio is at [localhost:54323](http://localhost:54323). Its SQL editor can run `supabase/demo-campaigns.sql` for additional example schedules. The local API uses port 54321 and Postgres uses 54322. Keep the local stack on a development machine, away from public networks.

Stop Next.js with Ctrl+C and run `npm run local:stop`. Restart with `npm run local:start` followed by `npm run dev`. The local database and owner persist. If you already have `.env.local`, restarting does not require setup. When pulling new migrations, use `npx --yes supabase@2.122.1 migration up --local` against the running stack.

Run Next.js on the host for this path: the CLI's `127.0.0.1` URL would refer to the app container itself inside Docker.

## Production

First follow [Supabase installation](installation.md) to create the database, private media bucket and first owner. Set the four variables from [.env.example](../.env.example). Use an HTTPS site origin such as `https://screens.example.org` and allow its `/accept-invite` and `/reset-password` URLs in Supabase Auth.

The three `NEXT_PUBLIC_*` values are embedded at build time. Rebuild after changing any of them. Keep `SUPABASE_SERVICE_ROLE_KEY` server-side; it is required at runtime for paired devices and invitations. Run `npm run doctor` with the deployment configuration before going live.

### Docker Compose with hosted Supabase

Put the four settings in `.env.local` on the host. Use a project URL reachable from both the browser and the app container.

```sh
docker compose --env-file .env.local up --build -d --wait
docker compose ps
```

Compose passes only public settings as build arguments and supplies the service key at runtime. The final image runs Next.js standalone as the unprivileged `node` user. Store the environment file outside version control and restrict host access to it. The app is stateless; back up Supabase Postgres and Storage separately.

Terminate HTTPS at a reverse proxy forwarding to `127.0.0.1:3000`. Preserve the original host and forwarded protocol, forward range requests for MP4 playback, and do not cache authenticated pages or API responses. With Caddy on the same host, for example:

```caddyfile
screens.example.org {
    reverse_proxy 127.0.0.1:3000
}
```

To rotate the server key, update the file and run `docker compose --env-file .env.local up -d --force-recreate`. For upgrades, review [migration notes](installation.md) first, then repeat the build command.

### Node.js

On a Node.js 24 host, set the environment before running `npm ci`, `npm run build` and `npm start`. Put the server behind HTTPS as above. The build needs network access for Google Fonts. Use a process manager to restart the service after a reboot.

### Vercel

Import the repository as a Next.js project with Node.js 24. Add the four settings under **Project → Settings → Environment Variables** for Production. Set `NEXT_PUBLIC_SITE_URL` to the stable production origin. Use a separate test database for preview deployments or leave all Supabase values unset for a fictional demo. Deploy, then redeploy after changing public settings. Use the stable origin for TV pairing so browser credentials survive deployments.

## Health checks

| Check | What it verifies |
| --- | --- |
| `GET /api/health` | Next.js is responding and the configuration has the expected structure. Returns HTTP 200 or 503, a boolean `ok` and a `mode` of `demo` or `connected`. No database requests or credentials. |
| `npm run doctor` | Reads shell variables, then `.env.local` and `.env`. In connected mode it checks the public Auth endpoint, server access to the workspace schema, pairing RPC, private 250 MB bucket and owner membership. Does not write to the database. |
| `npm run test:smoke` | Tests a running connected deployment. Set `SMOKE_BASE_URL` to its HTTPS origin. Checks health, sign-in and denial of unpaired player and media requests. |
| `npm run test:demo` | Exercises a running demo, including temporary campaign publication and browser isolation. |

Before sharing a deployment, confirm the health response says **connected**, sign in as the owner and [pair a test screen](installation.md#pair-a-tv). A healthy demo is not a connected workspace. If health returns 503, check the public settings used at build time and the runtime server key. For container startup failures, inspect `docker compose logs campussign`. Run the doctor from a checkout with Node dependencies installed and the same settings as the host.
