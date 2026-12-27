# Repository Instructions

## Build and Verification

Derive final commands from `package.json`, `pnpm-workspace.yaml`, and `drizzle.config.*`. Use these defaults:

```bash
pnpm install
pnpm dev                     # Local development
pnpm check                   # Run before finishing Svelte/TS changes
pnpm lint                    # Prettier check + ESLint
pnpm build                   # Run before finishing deployment/routing/server changes
pnpm test                    # If defined in package.json
pnpm exec vitest run         # If Vitest is configured without a test script
pnpm drizzle-kit generate    # Generate schema migrations
pnpm drizzle-kit migrate     # Execute migrations
```

- Always generate and run migrations through Drizzle Kit. Keep schema files and migrations aligned with the project config.

## Tooling

- **Svelte MCP**: Use before writing, reviewing, or refactoring Svelte or SvelteKit code.
  - Call `list-sections` to identify relevant documentation.
  - Fetch all relevant sections with `get-documentation`.
  - After writing Svelte code, run `svelte-autofixer` until it reports no issues or suggestions.
  - Generate a playground link only after the user asks for one, and only when the code was not written into the project.
- **Svelte file-editor**: Use this subagent for Svelte component/module work if available.

## Technology Stack

- **Framework**: SvelteKit with `@sveltejs/adapter-node`
- **UI**: Tailwind CSS and `shadcn-svelte`
- **Icons**: `@lucide/svelte`
- **Theme**: `mode-watcher`
- **Database**: Drizzle with PostgreSQL
- **Auth**: Better Auth
- **Forms**: Superforms and Zod
- **Email**: Resend and `better-svelte-email`
- **i18n**: Paraglide
- **Testing**: Vitest

Do not use frameworks or libraries just because they are installed. Keep optional infrastructure out of the project until its feature is being implemented.

## Svelte Implementation Patterns

Always treat this as a Svelte 5 project. Use runes, snippets, and fine-grained reactivity.

### Core State and Props

- Use `$props()` for component inputs. Always treat props as changeable.
- Use `$state` only for values that must update the template, a derived value, or an effect.
- Use `$state.raw` for large objects, API responses, or arrays that are reassigned entirely without deep mutation tracking.
- Use `$derived` for computed state, including values derived from props.
- Use `$derived.by` only when computation requires a multi-line function.

### Reactivity and Effects ($effect)

Never use `$effect` unless absolutely necessary (e.g., syncing with external non-Svelte libraries). Using `$effect` is almost always a sign the code should be refactored.

**❌ Wrong: `$effect` for computed state**

```svelte
let rowsPerPageValue = $state(String(data.query.rows));
$effect(() => {
  rowsPerPageValue = String(data.query.rows);
});
```

**✅ Right: Use `$derived`**

```svelte
let rowsPerPageValue = $derived(String(data.query.rows));
```

**❌ Wrong: `$effect` to react to state changes**

```svelte
let currentPage = $state(data.query.page);
$effect(() => {
  navUpdate({ page: currentPage });
});
<Select bind:value={currentPage} />
```

**✅ Right: React to events at the boundary**

```svelte
let currentPage = $state(data.query.page);
<Select bind:value={currentPage} onValueChange={(value) => navUpdate({ page: value })} />
```

**❌ Wrong: `$effect` for type conversion with `bind:`**

```svelte
let query = $state({ rowsPerPage: 10 });
let rowsPerPageValue = $state(String(query.rowsPerPage));
$effect(() => {
  const n = Number.parseInt(rowsPerPageValue, 10);
  if (!Number.isFinite(n) || n === query.rowsPerPage) return;
  query.rowsPerPage = n;
});
<Select bind:value={rowsPerPageValue} />
```

**✅ Right: Use getter/setter bindings**

```svelte
let query = $state({ rowsPerPage: 10 });
<Select
  bind:value={
    () => query.rowsPerPage.toString(),
    (value) => { query.rowsPerPage = Number.parseInt(value, 10); }
  }
/>
```

**Valid `$effect` Escape Hatch:**
When an effect must write state, track the external source and keep reads of the written target out of the dependency set using `untrack`:

```svelte
import { untrack } from "svelte";

let source = $state(0);
let target = $state(0);

$effect(() => {
  const next = source + 1;
  untrack(() => { target = next; });
});
```

Always write effects as browser-only by nature. For global event listeners, use `<svelte:window>` or `<svelte:document>` rather than `onMount` or an effect.

Use `createSubscriber` from `svelte/reactivity` to observe external sources. Use `$inspect.trace(label)` as the first line of a reactive block to debug update triggers.

If an effect genuinely needs explicit dependency control and the project uses `runed`, consider `watch`. Do not add `runed` only to avoid a small refactor.

### Component Architecture & Styling

Use modern Svelte replacements over legacy features:

- Use snippets and `{@render ...}` for reusable markup and component children.
- Use `<DynamicComponent>` for dynamic component rendering.
- Use `import Self from "./ThisComponent.svelte"` and `<Self>` for recursive rendering.
- Use classes with `$state` fields for shared reactive logic when it fits better than stores.
- Use `{@attach ...}` for new attachment code.
- Use `clsx`-style arrays and objects in `class` attributes for conditional classes.
- Use `onclick={...}` and other `on...` attributes for event listeners.
- Use keyed `{#each}` blocks with stable object identifiers. Never use the index as a key. Avoid destructuring if mutating the item.
- Use CSS custom properties for parent-to-child styling boundaries.
- Use `createContext` for typed context instead of unscoped shared module state when state must be per request or per tree.
- Enable `compilerOptions.experimental.async` in the `sveltekit()` plugin options in `vite.config.ts` to use `await` expressions and `hydratable` (requires Svelte >= 5.36).

### Legacy Features to Avoid in New Code

Avoid these legacy Svelte features in new or refactored code:

- `export let`, `$$props`, `$$restProps`
- `$: ` reactive blocks or assignments
- `<slot>`, `$$slots`, `<svelte:fragment>`
- `<svelte:component>` and `<svelte:self>`
- `use:action`
- `class:` directives
- `on:` event attributes (e.g., `on:click`)

## UI and Styling

- **shadcn-svelte**: All components are already pre-installed in `src/lib/components/ui/`. **Never run the CLI to install components, and never delete unused shadcn components during codebase cleanup.**
  - Never import components from a package named `shadcn-svelte`.
  - Import them only from local `#lib/components/ui/...` paths (SvelteKit 3 subpath imports, with explicit `.js`/`.svelte` extensions).
  - Use local component source as the final source of truth once a component has been copied into the project.
  - Customize with Tailwind classes using `class` and the local `cn()` helper.
- Available shadcn-svelte components: `accordion alert alert-dialog aspect-ratio avatar badge breadcrumb button calendar card carousel chart checkbox collapsible combobox command context-menu date-picker dialog drawer dropdown-menu form hover-card input input-otp label menubar navigation-menu pagination popover progress radio-group range-calendar resizable scroll-area select separator sheet sidebar skeleton slider sonner switch table tabs textarea toggle toggle-group tooltip`
- **Data tables**: Build them with `@tanstack/svelte-table` v9 and the local `table` component (see `server-data-table.svelte`).
- **Icons**: Always use `@lucide/svelte` (e.g., `<Search class="size-4" />`).
- **Theming**: Use `setMode("light" | "dark" | "system")` or `toggleMode` from `mode-watcher` for controls. Add `ModeWatcher` once in the root layout:

  ```svelte
  <script lang="ts">
  	import { ModeWatcher } from 'mode-watcher';
  	let { children } = $props();
  </script>

  <ModeWatcher />
  {@render children()}
  ```

## Backend and Services

- **Authentication**: Check current Better Auth documentation before implementing providers, plugins, adapters, session handling, or account flows.
  - _Server_: `createAuth()` builds `betterAuth({ ... })`; `initAuth()` assigns the exported `auth` from the server `init` hook after migrations, because the `mcp` and `cimd` plugins seed the database and OIDC discovery is read on creation. Never create it at import time.
  - _Hook_: `return svelteKitHandler({ event, resolve, auth, building });`
  - _OIDC_: use the `genericOAuth` plugin with `discoveryUrl` (PKCE and `client_secret_post` are defaults); start sign-in from the login screen with `authClient.signIn.social(...)` and sign out with `authClient.signOut({ callbackURL: '/login' })`. Provider policy is the only administrator admission control.
  - _Sessions_: keep local HttpOnly sessions, never persist access or refresh tokens, and retain the account ID token only as the RP-initiated logout hint.
  - _Cookies_: keep `sveltekitCookies(getRequestEvent)` last in the plugin list.
  - _MCP/OAuth_: the app is its own OAuth 2.1 server for MCP clients (`jwt`, `mcp`, `cimd` plugins). `/.well-known/*` goes to `auth.handler`, `/mcp` verifies bearer tokens itself, and SvelteKit's built-in CSRF check is replaced by `isForbiddenCrossSiteForm` (`vite.config.ts` sets `csrf.trustedOrigins: ['*']`). Expose new `/api/auth/*` endpoints only through the allow-list in `src/lib/oidc-policy.ts`.
- **Forms**: Always use Superforms with Zod. Follow the chain: `zod schema -> superforms -> formsnap -> shadcn-svelte form components`. Use `Form.Field`, `Form.Control`, and shadcn error components rather than ad hoc markup.
- **Email**: Use `better-svelte-email` for templates and Resend for delivery. Render components in server-only code, and send both HTML and plain text.
  ```ts
  import Renderer, { toPlainText } from 'better-svelte-email/render';
  const html = await new Renderer().render(EmailTemplate, { props });
  const text = toPlainText(html);
  ```

## People, Tracker and MCP

- **Person scope**: One login manages several people. `person` holds each applicant's profile, CV owner, search configuration, ranking criteria and their own Resend sender; `listing`, `lead`, `scrape_run`, application e-mail tables, `application_search`, `application` and the suppression list carry `personId`. Every query, service function, API handler and MCP tool must filter by it. Resolve the route param with `requirePerson(params)` (`src/lib/server/request-person.ts`); person pages live under `/p/[person]` and APIs under `/api/p/[person]`. Never pass a `person` row (it contains credentials) to a client; use `PersonSummary`.
- **Shared infrastructure**: LLM connections and models (`llm_connection`, `llm_model`) and `app_settings` are app-wide. Resolve a person's model with `getLlmConfig(person)` and always take the limiter from `getLlmLimiter(config)` so concurrent runs share the provider rate limit. Scrape refreshes run one at a time app-wide; e-mail runs are per person.
- **Tracker**: `src/lib/applications.ts` is the single source of truth for statuses, buckets (`responded`, `waiting`, `ghosted`, `closed`, `planned`; "ghosted" is derived from the date, never stored) and form/tool schemas. Business rules live in `src/lib/server/applications/service.ts`, which the Svelte pages and the MCP tools both call. The default UI and MCP view show only `responded`; never headline counts of merely sent applications.
- **MCP**: `src/routes/mcp/+server.ts` serves stateless Streamable HTTP; tools are registered in `src/lib/server/mcp/tools.ts` and each must be listed in `TOOL_SCOPES` (`scopes.ts`). Read tools carry `readOnlyHint`, deleting tools `destructiveHint`; tool errors that are safe to show use `ServiceError`.
- **DB-backed tests**: `service.db.spec.ts` runs only when `TEST_DATABASE_URL` and `DATABASE_URL` both point at the same migrated scratch database. Run unit tests with `NODE_ENV=test` if the shell exports `NODE_ENV=production`.

## Scraping

- When a source returns no listings without an error, compare its URL and selectors with the live page first. Portals redesign, and some answer an old URL with a small meta-refresh stub that `fetch` does not follow.
- Portals return jobs from other cities in a city search. Check each result's own location (`matchLocation` in `sources/location.ts`) instead of tagging it with the searched city.
- Never put a personal address in the scraper `USER_AGENT`. Websites can echo request headers into their pages, where the lead enrichment would pick it up as the business's contact.

## Local Database and Deployment

- **Database**: Use the project's own Podman PostgreSQL container `jobstrian-postgres` (port 5437) for local development. Treat production database provisioning as separate infrastructure.
- **Debugging**: Keep deployment fixes scoped to the exact failing layer. Identify the failing command first in Coolify or Railpack before fixing it.

For Coolify and Railpack:

- If `pnpm-workspace.yaml` exists in a single-package app, keep a non-empty `packages` list with `.` included.
- Use `engines.node` to pin compatible Node behavior when dependencies require a minimum patch version. Railpack reads it as the runtime version; do not duplicate it in `railpack.json`.
- Read deployment environment variables from `process.env`. Load `.env` only after checking that the file exists.
- Validate required OIDC and Better Auth environment variables before serving requests.
- Register the documented callback and post-logout URLs in the identity provider.
- Let Railpack handle the install phase unless a project-specific reason requires otherwise.
- Prefer explicit deploy or runtime migration and seed steps when Coolify supports them.
- Keep build-time migration and seed scripts idempotent when they must run during image builds.
