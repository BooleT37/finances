# Finances - Project Documentation

A personal finance management application built with modern web technologies.

## Tech Stack

- **Framework**: [TanStack Start](https://tanstack.com/router/latest/docs/framework/react/start/overview) - Full-stack React framework with SSR
- **Router**: [TanStack Router](https://tanstack.com/router) - Type-safe routing
- **UI Library**: [Mantine](https://mantine.dev/) - React components library
- **API Layer**: [tRPC](https://trpc.io/) - End-to-end typesafe APIs
- **Database**: [Prisma](https://www.prisma.io/) - Next-generation ORM
- **Build Tool**: [Vite](https://vitejs.dev/) - Fast build tool with HMR

## Configuration

- **Path Aliases**: `~/*` maps to `./src/*` (configured in tsconfig.json + vite-tsconfig-paths)
- **Scroll Restoration**: Enabled globally
- **Preloading**: Disabled by default (opt-in per route with `preload="intent"`)
- **404 Handling**: Global `defaultNotFoundComponent` in router config

## Documentation

Detailed framework-specific documentation is split into separate files:

### TanStack Router Documentation

- **[API Reference](docs/tanstack-router-api.md)** - Complete API reference for TanStack Router types, hooks, and components
- **[Guide](docs/tanstack-router-guide.md)** - Comprehensive guide covering all Router features
- **[Routing](docs/tanstack-router-routing.md)** - File-based routing, dynamic routes, and route configuration
- **[Installation](docs/tanstack-router-installation.md)** - Installation and setup instructions
- **[Setup & Architecture](docs/tanstack-router-setup.md)** - Project setup and architectural patterns

### Project Structure

- **[Project Structure](docs/project-structure.md)** - Bulletproof-react conventions, feature folder layout, import rules

### Feature Documentation

Each feature has a dedicated documentation file at `src/features/{feature}/{FEATURE}.md` describing its domain concepts, business rules, and known limitations. Use the `feature-docs` skill when creating or editing one. Read the relevant feature doc(s) before implementing significant new UI or writing tests for that feature:

- [Transactions](src/features/transactions/TRANSACTIONS.md)
- [Import](src/features/import/IMPORT.md)
- [Budgeting](src/features/budgeting/BUDGETING.md)
- [Yearly Budgeting](src/features/yearlyBudgeting/YEARLY_BUDGETING.md)
- [Categories](src/features/categories/CATEGORIES.md)
- [Sources](src/features/sources/SOURCES.md)
- [Subscriptions](src/features/subscriptions/SUBSCRIPTIONS.md)
- [Saving Spendings](src/features/savingSpendings/SAVING_SPENDINGS.md)
- [Project Users](src/features/projectUsers/PROJECT_USERS.md)
- [Project](src/features/project/PROJECT.md)

## Development

```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Build for production
npm run build

# Run type checking
npm run typecheck
```

The dev server runs on **https** (`https://localhost:3002`, Playwright on `https://localhost:3001`) with a self-signed certificate from `@vitejs/plugin-basic-ssl`, because some third-party redirect callbacks only accept https URLs. The browser shows a certificate warning the first time. Nitro hands requests to the app as plain http, so Better Auth's `baseURL` uses `protocol: 'https'` rather than `'auto'`; otherwise it would build `http://` callback URLs and mismatched cookie names. Over HTTP/2 a browser sends the host only as `:authority`, which Nitro's dev proxy drops, so a small plugin in `vite.config.ts` copies it into a `host` header; without it every URL built from the request host (OAuth and bank redirects) points at Nitro's internal worker address.

## Code Quality

**Always run these checks after every code change before considering a task done:**

```bash
npm run typecheck && npm run lint && npm run format:check
```

To auto-fix lint and formatting issues:

```bash
npm run lint:fix && npm run format
```

Pre-commit hooks (Husky + lint-staged) run automatically on `git commit` — ESLint check + Prettier check on staged `src/**/*.{ts,tsx}` files, then a full `tsc --noEmit`. The commit is blocked if any check fails.

## Commits

Use **atomic commits** (one logical change per commit) and **[conventional commits](https://www.conventionalcommits.org/en/v1.0.0/)** format:

```
<type>[optional scope]: <description>
```

Common types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `style`, `perf`, `build`, `ci`

Examples:
- `feat(transactions): add cost sign flip on category change`
- `fix(forecasts): correct sum negation for income categories`
- `test(e2e): add unsaved-changes confirm dialog test`
- `chore: update dependencies`

**When to commit:**
- Do not commit automatically if it's unclear whether the work is finished. If the conversation is shifting to a new topic but there are uncommitted changes, ask the user whether they want those changes committed first.
- In general, prefer asking "should I commit this?" rather than committing without prompting.
- Exception: skills that explicitly instruct committing as part of their workflow (e.g. `implement-ai-issues`, `fix-pr-comments`) should commit without asking — the skill description is the authorisation.

**Keeping history clean (unpushed commits):**
- If a commit exists locally but has not been pushed yet, and we decide to change the implementation, **squash the new changes into that commit** rather than adding a follow-up commit. Keep the history clean.
- Keep commits scoped — do not bundle unrelated changes into one commit.

**Pushing:**
- **Never push** unless the user explicitly asks, or it is part of a skill's workflow.
- Once commits have been pushed, **do not rewrite history** (no rebase, no amend, no force-push) unless the user explicitly asks for it.

## Testing

Run E2E tests (starts dev server automatically):

```bash
npm test
```

Open interactive test UI:

```bash
npm run test:ui
```

After making UI changes, run `npm test` to verify nothing broke. The Playwright MCP server is configured in `.mcp.json` — Claude can also use it to interactively inspect the app in a real browser.

**Manual checks use the local database.** The local database (`DATABASE_URL` in `.env`) exists for testing, so check things in the browser against it rather than setting up a separate one. Add whatever a check needs: users, projects, transactions, settings. Never delete or change data you didn't create. Cleaning up afterwards isn't needed, unless the data you left would get in the way of later checks.

## Translations (i18n)

Uses **react-i18next** with feature-colocated translations. Each feature owns its namespace:

1. Create `src/features/{feature}/locales/en/{feature}.json` and `ru/{feature}.json`
2. Export from `src/features/{feature}/i18n.ts`:
   ```ts
   import en from './locales/en/{feature}.json';
   import ru from './locales/ru/{feature}.json';
   export const i18nResources = { en: { {feature}: en }, ru: { {feature}: ru } } as const;
   ```
3. Register in `src/lib/i18n/index.ts` — spread into the `resources` object
4. Add the locales path to `.vscode/settings.json` → `i18n-ally.localesPaths`
5. Use in components: `const { t } = useTranslation('{feature}');`

Types are inferred automatically via `as const` — no manual type maintenance needed. See [docs/project-structure.md](docs/project-structure.md) for the full pattern.

## Analytics (PostHog)

All `createServerFn` POST mutations are auto-captured by the global `posthogTrackingMiddleware` (in `src/middlewares/tracking/`), registered in [src/start.ts](src/start.ts). Events are named `serverfn_<functionName>` (e.g. `serverfn_createTransaction`) and carry `name`, `timestamp`, `environment`, `durationMs`, `success`, the tracked `input` (see below) and, on failure, `error`. The `environment` field is `VERCEL_ENV` on Vercel (`production` / `preview` / `development`) or `NODE_ENV` locally. Filter by it in PostHog to separate prod traffic from preview/dev noise. We don't track anything in test environment

PostHog is a third party, and every event is tied to the user's name and email. So to adhere to our privacy policy, a server function's input is sent only as far as the function's own rules allow:

- **Every POST server function adds `trackInput<Input>(rules)` to its middleware**, after the auth middleware. `Input` is the type its `validator` takes. A function without it sends no `input` at all.
- Numbers, booleans and `null` are sent as they are. Every `string` field needs a rule, enums and fields inside arrays and nested objects included, and `tsc` fails until it has one. The rules:
  - `'send'` sends the value cut to 200 characters, with `…` added when it was cut. Use it for amounts, dates, labels and enums.
  - `'sendFull'` sends the value uncut. Only for strings that mean nothing once cut, such as ids and trace ids.
  - `'length'` sends `{ length }`. Use it for large payloads like file contents.
  - `'omit'` sends nothing. Use it for free text the user types (descriptions, comments, notes), another person's name or email, credentials, codes and tokens, and anything derived from them, like a hash of a description.
- A field holding an object or array with strings in it takes nested rules, or `'omit'` for the whole field.
- Middleware gets the input before validation, so a client can send fields the type doesn't declare. At runtime a string without a rule is dropped.

```ts
.middleware([
  authMiddleware,
  trackInput<CreateItemInput>({
    name: 'send',
    note: 'omit',
    price: 'send',
    lines: { label: 'send', comment: 'omit' },
  }),
])
```

A failed call sends `error: { type, code?, issues? }`. That is the error's class name, its `code` when it has one (Prisma's `P2003`, for example), and for validation errors the failed field paths with their Zod issue codes. The message itself is never sent, because Prisma's messages repeat the query's arguments verbatim. The full error goes to the server log.

Only files in `src/middlewares/tracking/` may import `~/server/posthog`, which ESLint enforces with `no-restricted-imports`. New analytics belong in that folder, so every event goes through the rules above.

Required env vars (set on Vercel for production, in `.env` for local):
- `POSTHOG_API_KEY` — Project API key
- `POSTHOG_HOST` — defaults to `https://eu.i.posthog.com`

`distinctId` is the session user's id, falling back to `'anonymous'` when no session resolves (e.g. an unauthenticated call rejected by `authMiddleware`). When a session does resolve, the user's `email`/`name` are attached as PostHog **person properties** via `$set` (not event properties) — this is what makes `person_display_name` show the name instead of the raw distinct_id. Events emitted before auth shipped are under the old hardcoded `finances-t3` distinctId `clg6kpbtn0000mr081ntz0f8i` — history is split at that point unless the ids are aliased in PostHog.

The middleware resolves the session itself via `getSessionForRequest` (`~/server/getSessionForRequest`) rather than reading `authMiddleware`'s context: it is registered globally, so it runs *outside* the per-function middleware and `next()` throws on failure, which would drop the user from exactly the failed events worth attributing. `getSessionForRequest` memoises per request (keyed on `getRequest()`), so this shares one lookup with `authMiddleware` instead of doubling them. A session that fails to resolve is logged and reported as anonymous — analytics must never fail a request.

## Tracing (Langfuse)

LLM calls are traced in [Langfuse](https://langfuse.com). [src/server/langfuse.ts](src/server/langfuse.ts) starts the OpenTelemetry Node SDK with a `LangfuseSpanProcessor` for traces and creates a `LangfuseClient` (`langfuseClient`) for scores. The `environment` comes from `VERCEL_ENV` / `NODE_ENV`, the same way as PostHog.

Required env vars (set on Vercel for production, in `.env` for local):
- `LANGFUSE_PUBLIC_KEY`
- `LANGFUSE_SECRET_KEY`
- `LANGFUSE_BASE_URL` — e.g. `https://cloud.langfuse.com` (EU)

If any of them is missing, or Langfuse fails to start, tracing is off and a warning is logged; everything else works the same. Tracing must never fail a request: `flushLangfuse()` only logs its errors, and code that sends scores catches its own.

- **Flush before returning.** On Vercel a function freezes as soon as it responds, so anything still queued is lost. Spans are exported immediately, and every server function that traces or scores must `await flushLangfuse()` before returning (in a `finally`, so failed runs are sent too).
- **Keep Langfuse code in a `langfuse/` folder** next to the code it traces. Each wrapper takes the real step as a callback (`traceX(input, () => doX(input))`), so the business code reads the same with or without tracing.
- **Use `isTracingOn`** before handing a trace id to the client: with tracing off, spans are no-ops and their ids are all zeros.
- **Names are a stable API.** Dashboards, filters and evaluators in Langfuse rely on trace, observation and score names, so don't rename them casually.
- **Score ids derived from the trace id** (e.g. `${traceId}-<score name>`) make a re-sent score replace the old one instead of duplicating it.
- **Model and cost.** Record the model and token usage on generations. Only pass `costDetails` when Langfuse's pricing table doesn't know the model.
- **Reading traces from the terminal.** Use `langfuse-cli` with `LANGFUSE_HOST` set to `LANGFUSE_BASE_URL`, e.g. `npx langfuse-cli api observations list --trace-id <id> --fields core,basic,io`. The CLI's legacy `traces` endpoints are deprecated.

## Authentication & Projects

Auth is implemented via [Better Auth](https://better-auth.com) (`src/server/auth.ts`), self-hosted with a Prisma adapter — email/password (invite-only, no public sign-up) and Google OAuth (auto-links to an existing account by email match).

- **`Project` is the ownership boundary, not `User`.** A `User` belongs to exactly one `Project` for life (`User.projectId`, no join table, no project switching). Every domain model (`Category`, `Source`, `SavingSpending`, `Subscription`, `Expense`, `Forecast`) has `projectId`, not `userId`. `ProjectSetting` (renamed from `UserSetting`) is 1:1 with `Project`.
- **Every protected `createServerFn` must attach `.middleware([authMiddleware])`** (`src/middlewares/authMiddleware.ts`) explicitly — a route's `beforeLoad` guard only protects the UI, never the underlying RPC (server functions are directly callable regardless of which route renders them). The middleware resolves the session and injects `{ userId, projectId, role }` into `context`; handlers filter/stamp all Prisma calls with `context.projectId`.
- **Single-row `update`/`delete` calls** (`prisma.<model>.update/delete({ where: { id } })`) can't fold `projectId` into that `where` clause (Prisma only accepts unique fields there). Use `assertOwnedByProject` (`~/shared/utils/assertOwnedByProject`) as a guard before the call — it throws if the row's `projectId` doesn't match the caller's.
- **Cross-project relations are composite foreign keys.** Every relation from one project-scoped model to another references `(id, projectId)`, never `id` alone — e.g. `Expense.category` is `@relation(fields: [categoryId, projectId], references: [id, projectId])` — backed by `@@unique([id, projectId])` on the referenced model. The database rejects a reference to another project's row outright, so handlers don't need to verify each relation by hand. The trade-off: such an FK **cannot use `onDelete: SetNull`** (`projectId` is required, and SetNull nulls *every* column of the FK), so they are `Restrict`. Therefore, **before deleting a row that other rows reference, null the referencing column explicitly in the same transaction** — see `deleteSource`, `deleteSubscription`, `clearSubcategoryReferences`. When the domain wants the deletion blocked rather than the reference cleared, guard it in the handler with a clear error instead — see `deleteSavingSpending`. Never rely on the UI alone for that rule: server functions are directly callable.
- **Technical metadata fields are the exception to composite foreign keys.** A field that records something about a row rather than a business relation, such as `createdById`, references `User.id` alone with `onDelete: SetNull`. Its value comes from the session, never from client input, so it can't point at another project. A composite FK couldn't use `SetNull`, and `Restrict` would make it impossible to remove a user who has ever created a row.
- **Audit fields.** Every user-facing model has `createdAt` (`@default(now())`), `createdById`, `updatedAt` (`@default(now()) @updatedAt`) and `updatedById`. A model that is only ever created and deleted has no `updatedAt`/`updatedById`. Session, Account and Verification are not covered. `createdById` and `updatedById` are not set automatically: every handler writes `context.userId` into them itself. Set both on create, so `updatedById` always goes with `updatedAt`, and set `updatedById` on every update, including side-effect writes like nulling a reference before a delete or recalculating a derived value. They are nullable, and null means unknown: rows from scripts or from before these fields existed, and rows whose author was removed.
- **Every table must have RLS enabled.** Production is Supabase, which auto-grants `anon`/`authenticated` — the roles behind its public PostgREST API — *every* privilege on each new table in `public` (see `pg_default_acl`). Row-level security with no policies is the only thing making a table unreachable for them; the app's own role bypasses RLS, so enabling it costs nothing and no policies are needed. **Any migration that creates a table must end with `ALTER TABLE "<Name>" ENABLE ROW LEVEL SECURITY;`** — without it, that table (and `Session`/`Account` hold session tokens and password hashes) is world-readable and -writable via the project's anon key the moment it ships. `20260716120000_enable_row_level_security` backfilled this for every existing table.
- **Authoring a migration.** `prisma migrate dev --create-only` refuses to run in a non-interactive shell, so generate the DDL with `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`, save it as `prisma/migrations/<YYYYMMDDHHMMSS>_<name>/migration.sql`, and apply it with `npx prisma migrate deploy`. **Wrap the whole file in `BEGIN;` / `COMMIT;`** — Prisma sends the statements one at a time with no implicit transaction, so a failure halfway through leaves the database partially migrated *and* the migration marked failed, which then has to be untangled by hand. Afterwards run one e2e spec (`npx playwright test test/e2e/budgeting/budgeting.editing.spec.ts`): the Playwright harness applies every migration to a clean container, which is the only thing that proves the migration works from scratch rather than only against your local database.
- **`role` (`user`/`admin`) only gates adding or removing project users and the category autofill switch** — both live on the same `/settings/project` page (open to everyone), composed at the route level from different features. Only admins can change the switch via `setCategorySuggestionsEnabled` (non-admins don't see the switch at all), and `ProjectUsersTable` is shown to everyone but only offers its add and remove actions when `useIsAdmin()` (`~/shared/hooks/useIsAdmin`) is true, matching the `adminMiddleware` on `createProjectUser` and `deleteProjectUser`. Every other feature is equally accessible to any project member regardless of role. See [Project Users](src/features/projectUsers/PROJECT_USERS.md) and [Project](src/features/project/PROJECT.md).
- **Bootstrapping a new environment** (fresh `Project` + first admin `User` + `ProjectSetting`) is done via `scripts/bootstrap-project.ts`, never through the UI (sign-up is closed). **Nobody can reset another user's password from the app** — a user can only change their own (current password required, via Better Auth's built-in `changePassword`). `scripts/reset-password.ts` resets any user's password directly on any environment, for when someone forgets theirs and can't sign in to change it themselves. Both scripts prompt interactively for credentials/connection strings rather than taking them as arguments or hardcoding them — never hardcode a real secret or connection string in these files even though they're tracked in git. **One-off scripts don't belong in the repo** — name them `scripts/*.local.ts`, which is gitignored (the one-time pre-auth data migration was done this way).

## Notes

- Run `npm run dev` to auto-generate routeTree.gen.ts when routes change
- **Dates**: Use [dayjs](https://day.js.org/) for all date handling — never native `Date`. The `datetimeCodec` in `src/shared/codecs.ts` decodes ISO strings to `dayjs.Dayjs` objects. The only exception is Prisma `where` clauses, which require native `Date`. As of Mantine v9, the date components (`DatePickerInput`, `MonthPickerInput`, `YearPickerInput`, `MonthPicker`, `YearPicker`, etc.) work with **string** values (`ISO_DATE_FORMAT`), not `Date` — their `value`/`onChange` and `getDayProps` deal in strings. Form state for date fields follows suit and is typed `string | null` (never `Date`/`dayjs`); convert to/from `dayjs` only at the API read/write boundary (e.g. `transactionToFormValues.ts`, the save atoms in `transactionSidebarMolecule.ts`/`subscriptionInlineEditMolecule.ts`). The shared `DatePickerWithTodayInput` wrapper is a thin pass-through around `DatePickerInput` (adds the today-highlight via `getDayProps`) — it performs no type conversion.
- **Date-format constants**: Never hardcode a dayjs format string. Always use the constants from `~/shared/constants`: `ISO_DATE_FORMAT` (`'YYYY-MM-DD'` — the machine/interchange format used for the backend API *and* Mantine date-component string values), `DATE_FORMAT` (`'DD.MM.YYYY'` — human display) and `MONTH_DATE_FORMAT` (`'MMMM YYYY'` — human display). If you need a format none of these covers, add a new named constant there rather than inlining a literal. Wherever a parameter, field, or state value is typed `string` and represents a date (e.g. a form's `date`/`firstDate`, a Mantine date-component value), assume `ISO_DATE_FORMAT` — no need to annotate this per-field with a comment.
- **Variable naming**: Never use `t` as a shorthand for a transaction — `t` is reserved for the i18n translation function from `useTranslation`. Use `tx` or the full name `transaction` instead.
- **Entity map lookups**: Always use `getOrThrow(map, key, 'Label')` from `~/shared/utils/getOrThrow` when reading from an entity map (e.g. `categoryMap`, `sourceMap`). Never use optional chaining (`map?.[key]`) — a missing key is a data integrity error and should throw, not silently return `undefined`.
- **Spell-checker warnings**: When the IDE reports spell-checker warnings for technical strings (CSS class names, XPath selectors, library prefixes, etc.), add the flagged words to `.vscode/spellright.dict` to suppress future noise. Do this in the same commit as the code that introduced them.
- **Interactive elements**: Never use `<Anchor>` (or bare `<a>`) for click actions without a real `href`. An `<a>` without `href` is not a link in the ARIA sense — screen readers and Playwright's `getByRole('link')` won't find it. Use `<Anchor component="button">` to keep the visual link style while rendering a proper `<button>` element.
- **Icon-only row actions**: Any row-action button that's icon-only (no visible label, e.g. an `ActionIcon` for edit/copy/delete in a table row) always requires a `Tooltip` wrapping it, even when the action seems self-explanatory from the icon alone — hovering must reveal what the button does. If the button can also be `disabled`, wrap it in a single `Tooltip` whose `label` switches between the normal action description and a reason-for-disabled message (see `RowActions.tsx` in `categories`/`transactions` for the pattern), rather than toggling the `Tooltip`'s own `disabled` prop — the user should always get a tooltip, whichever one applies.
- **Cost sign convention**: All `cost`/`sum` fields are sent from the API as **negative for expense categories** (`isIncome === false`) and **positive for income categories**. Negation happens in each feature's `api.ts` handler using `adaptCost` from `~/shared/utils/adaptCost`. The category must be included in the Prisma query (via `include: { category: true }`) to access `isIncome`, but only `categoryId` is exposed to the client (the `category` object is stripped by `schema.encode()`).
  - **Transactions and forecasts** can carry both positive and negative costs. Display rule: expense costs always shown with `"-"`, income costs without. The user may input either sign in a form field, but it is corrected the latest before DB write based on `category.isIncome`. Never call `.abs()` when populating form fields from API data — keep the sign as received.
- **Month convention**: Always use **0-based months (0-11)** everywhere — in Jotai atoms (`selectedMonthAtom`), API calls, DB fields, and all business logic. This matches dayjs's `.month()` return value and the database storage. The only place to convert to 1-based is in ISO date strings or `'YYYY-MM'` keys (e.g. `TODAY_MONTH + 1` in `today.ts` when building a dayjs string). Use `selectedMonthKeyAtom` (string `'YYYY-MM'`) only for display/storage; use `selectedMonthAtom` (0-based number) for all logic.
- **Never silence the rule "react-hooks/exhaustive-deps", instead try to follow it. If unsure, ask the user
- **Comments**: Avoid code comments. The code should explain itself — always prefer good function/variable names and well-chosen abstractions over a comment. Only add a comment when genuinely necessary to explain extra-complex business logic that names alone cannot convey (e.g. a non-obvious domain rule and *why* it exists).
- **No barrel files**: Never create `index.ts` (or `index.tsx`) files that only re-export from sibling modules. Import each symbol directly from the file that defines it (e.g. `./ThisMonthCell/ThisMonthCell`, not `./ThisMonthCell`).
- **Costed hover lists**: When rendering a hover popup with a list of costed things — transactions, subscriptions, forecast line items — use the shared `CostList` component (`~/shared/components/CostList`) inside a Mantine `HoverCard` — never a dark `Tooltip`, and don't hand-roll the rows. `CostList` is only the dropdown content (wrap it in `HoverCard` yourself); it takes `items` (`{ key, name, cost, extra?, secondary? }`), an optional `title`, and an optional `limit` (shows a "show more" link beyond that count; omit to show all). `extra` is a dimmed trailing detail the caller formats itself — a date (via `DATE_FORMAT`) for transactions and subscriptions, the formula and quantity for forecast line items, nothing when there's nothing to add. Use `secondary: true` to dim a row (e.g. an already-paid subscription) and fold any suffix like "(оплачено)" into `name`.
- **Mutations**: In React components, prefer `mutate` with an `onSuccess` callback over `mutateAsync` + `await`. Outside of React components (e.g. in Jotai atom write functions or stores), always use `mutateAsync` — TanStack Query's per-call lifecycle callbacks (`onSuccess`, `onError`, `onSettled`) are tied to the observer/component lifecycle and silently do nothing outside of it.
- **Types**: Don't create types you don't need. Use the types derived from a feature's `schema.ts` instead of declaring your own, and don't add aliases that `Pick`/`Omit` properties when the original type works just as well. Don't `Pick` just one or two properties or use indexed access like `Subscription['cost']` where the plain type (`Decimal`) can be written inline.
- **Non-null assertions**: Never use `!`, even when the business logic guarantees the value is there. Check it explicitly and throw an `Error` that says what was missing. ESLint flags them with `@typescript-eslint/no-non-null-assertion`.
- **Wrong abstractions**: Duplication is cheaper than the wrong abstraction ([Sandi Metz](https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction)). Don't write a function that does two different things depending on an input value; write two functions. Likewise, when a new case almost fits an existing function, write a separate function instead of adding a parameter or flag that switches its behavior. If shared code already branches on such parameters, inline it back into its callers, keep only what each caller needs, and extract again from the duplication that's left.
- **Grouping arrays**: Always prefer `Object.groupBy(items, keyFn)` over manually accumulating into a `Map`/object with a `for` loop. Node/TS support it (target/lib include ES2024) — reach for it first rather than hand-rolling the accumulator. Its result is a `Partial<Record<K, T[]>>`, so a value can be `undefined`; guard for that when iterating (e.g. `if (!group) continue;`).
- **Database transactions in server functions**: When a `createServerFn` handler performs multiple related database operations (e.g. a read that a later write depends on, or several writes that must all succeed or none should), wrap them in `prisma.$transaction(async (tx) => { ... })` and use `tx` for every call inside it. This keeps the operations atomic and prevents another concurrent request from seeing or acting on an inconsistent intermediate state.
- **Cross-feature imports**: Never import a type or value directly from another feature's internal files (e.g. `~/features/subscriptions/components/SubscriptionSidebar/subscriptionFormValues`). If the type is small, duplicate it locally. If it genuinely needs sharing, move it to `~/shared`. Utilities from `~/features/categories` (category IDs, tree data) and similar foundational features are an exception — they act as shared infrastructure and can be imported freely.