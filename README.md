# Jobstrian

[Setup](#setup) · [Features](#features) · [MCP Server](#mcp-server) · [Authentication Setup](#authentication-setup) · [Development](#development) · [Coolify Deployment](#coolify-deployment) · [Agent Instructions][agents]

Automated job search, nearby business lead discovery, and application tracking for Austria. One OIDC-protected login manages multiple people, each with their own profile, CV, search configuration, and Resend e-mail sender, while sharing configured AI connections.

## Setup

### 1. Dependencies

```bash
pnpm install
pnpm exec playwright install chromium   # required for browser-backed portal adapters
```

### 2. Environment Variables

Copy `.env.example` to `.env` and fill in the required values (see [Environment Variables](#environment-variables) for details):

```bash
DATABASE_URL="postgres://postgres:postgres@localhost:5432/jobstrian"
ORIGIN="http://localhost:5173"
BETTER_AUTH_SECRET="…"                   # openssl rand -hex 32
OIDC_ISSUER="https://identity.example.com/realms/admins"
OIDC_CLIENT_ID="jobstrian"
OIDC_CLIENT_SECRET="…"
GEOAPIFY_API_KEY="…"                     # Geoapify Autocomplete API
```

If using the local Podman command below, also set `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB` in `.env`.

### 3. Database (Podman)

```bash
podman run --name postgres-sveltekit --env-file .env \
  --publish 5432:5432 \
  --volume postgres-sveltekit-data:/var/lib/postgresql/data \
  --detach postgres:18-alpine

pnpm db:migrate
```

### 4. Start and Configure

```bash
pnpm dev
```

1. Open `http://localhost:5173/login` and sign in via OIDC (provider access policy controls who can sign in).
2. Create a person on `/` and configure their address, role keywords, and business categories under `/p/<slug>/settings`.
3. Add an AI connection under **App-Einstellungen → KI-Verbindungen** (OpenAI, Anthropic, or OpenAI-compatible Chat Completions), save models, and click **Prüfen** to verify at least one model before running updates or AI imports.
4. Upload a PDF CV (max 10 MB) and trigger the AI profile import in the person's settings, then click **Aktualisieren** on their overview.

### Resend E-Mail Setup (Optional)

Each person sends from their own address with their own Resend settings in `/p/<slug>/settings`:

1. Create a full-access API key in Resend and paste it into **Resend API-Key**.
2. Enter the sending domain, sender local part, sender name, and reply-to address.
3. Click **Resend-Status prüfen**, add the shown DNS records, verify the domain in Resend, then click **Resend-Status prüfen** again.
4. Create a Resend webhook for `https://<your-domain>/api/webhooks/resend/<person-slug>` (enable `email.bounced` and `email.complained`) and paste the signing secret into **Webhook Secret**. For local development, use a public tunnel URL.
5. Click **Test-E-Mail senden** to verify delivery to the reply-to address.

## Features

- **Multi-person workspaces**: `/` lists all people; `/p/<slug>` holds Übersicht, Stellen, Betriebe, Bewerbungen, and Einstellungen. Slugs stay fixed across renames so links and Resend webhooks remain valid.
- **Portal scraping**: Searches `hokify`, `willhaben` Jobs, `karriere.at`, and `AMS eJob-Room` (Playwright) for configured role keywords and cities (or the validated home address city). One refresh runs at a time app-wide.
- **Nearby businesses**: Queries OpenStreetMap (Overpass) for configured categories within a radius, scans same-origin contact/imprint/recruiting pages for e-mail addresses, and reviews candidates with the LLM. Manual edits to websites, phones, and e-mails remain authoritative.
- **AI ranking and drafts**: Scores jobs and businesses against weighted criteria (0–5 per criterion), skips unchanged entries via fingerprints, and drafts German speculative application e-mails.
- **Structured CV profile**: Maintains skills, employment, education, and certifications manually or via editable AI extraction from an uploaded PDF.
- **Application tracker (`Bewerbungen`)**: Groups applications into search episodes and opens on **Rückmeldungen** (replied, interview, offer, accepted), with muted tabs for **Wartet**, **Keine Antwort** (configurable threshold, default 21 days), **Abgeschlossen**, and **Geplant**.
- **Automatic e-mails**: Queues one CV-backed e-mail per eligible business, paced 09:00–18:00 (`Europe/Vienna`) with a configurable daily limit and optional weekend sending (**Auch am Wochenende senden**).

## MCP Server

Jobstrian is an OAuth 2.1 authorization server and stateless Streamable HTTP MCP server (`POST {ORIGIN}/mcp`):

```bash
claude mcp add --transport http jobstrian https://<your-domain>/mcp
codex mcp add jobstrian --url https://<your-domain>/mcp
```

Clients register dynamically or via Client ID Metadata Documents and authenticate through OIDC plus the consent screen (manage or revoke under **App-Einstellungen → Verbundene Apps**). Discovery lives at `/.well-known/oauth-protected-resource/mcp` and `/.well-known/oauth-authorization-server/api/auth`.

| Scope                | Tools                                                                                                                                                |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `applications:read`  | `list_people`, `get_overview`, `list_searches`, `list_applications`, `get_application`                                                               |
| `applications:write` | `create_search`, `update_search`, `create_application`, `update_application`, `set_application_status`, `add_application_note`, `delete_application` |

Tools take the person's slug in `person` (see `list_people`). `list_applications` returns only real replies by default and reports `bucket_counts`.

## Authentication Setup

Jobstrian shows its own login screen, then starts Better Auth's generic OIDC flow (authorization code + PKCE S256, `client_secret_post`) and returns to the originally requested page. Server-side sessions last seven days without extension; logout ends the local session and the provider SSO session via RP-initiated logout.

- Public Client: Off
- Callback URL: `/api/auth/callback/oidc`
- Logout Callback URL: `/login`
- MCP clients use Jobstrian's own OAuth server; `/consent` and `/mcp` are served from `ORIGIN`, so it must match the public URL.
- Required authentication variables: `ORIGIN`, `BETTER_AUTH_SECRET`, `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` (see [Environment Variables](#environment-variables)).

Production app, issuer, and discovered provider URLs must use HTTPS; plain HTTP is accepted only for loopback development.

## Development

| Command            | Purpose                                  |
| ------------------ | ---------------------------------------- |
| `pnpm dev`         | Start local dev server                   |
| `pnpm check`       | Run `svelte-kit sync` and `svelte-check` |
| `pnpm lint`        | Run Prettier check and ESLint            |
| `pnpm test`        | Run Vitest unit tests                    |
| `pnpm build`       | Build production bundle                  |
| `pnpm db:generate` | Generate Drizzle migration files         |
| `pnpm db:migrate`  | Apply pending Drizzle migrations         |

Pending migrations apply automatically on server startup in both dev and production. See [AGENTS.md][agents] for architecture, conventions, and DB-backed test instructions.

## Coolify Deployment

| Setting        | Value    |
| -------------- | -------- |
| Build Pack     | Railpack |
| Base Directory | `/`      |

Railpack installs and builds with the `pnpm` version from `packageManager`. `railpack.json` installs the Playwright Chromium headless shell and its runtime libraries, and starts the server with a `10M` default `BODY_SIZE_LIMIT`. Pending migrations apply automatically at server startup.

### Environment Variables

#### Required

| Variable             | Purpose                                                                                   |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `DATABASE_URL`       | PostgreSQL connection string.                                                             |
| `BETTER_AUTH_SECRET` | Auth secret — generate with `openssl rand -hex 32`.                                       |
| `ORIGIN`             | Public URL of the deployed app (e.g. `https://<your-domain>`); also needed at build time. |
| `OIDC_ISSUER`        | Exact OIDC issuer URL from the provider discovery document.                               |
| `OIDC_CLIENT_ID`     | Confidential OIDC client identifier registered for Jobstrian.                             |
| `OIDC_CLIENT_SECRET` | Confidential OIDC client secret.                                                          |
| `GEOAPIFY_API_KEY`   | Server-side Geoapify Autocomplete API key for Austrian address and city suggestions.      |

CV uploads are hard capped to **10 MB** by backend validation.

[agents]: AGENTS.md
