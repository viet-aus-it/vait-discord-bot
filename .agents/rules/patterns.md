# Rule: Framework & Library Patterns

## Discord.js Patterns

- **Version**: discord.js v14
- **Commands**: Use `SlashCommandBuilder` from `discord.js` (not `@discordjs/builders`)
- **Interactions**: Handle via `ChatInputCommandInteraction`, `ContextMenuCommandInteraction`
- **Permissions**: Check permissions before executing commands
- **Error Handling**: Use oxide.ts, either wrap a throwing promise with `Result.safe(...)` or return `Ok()`/`Err()` explicitly (both encouraged). Record the span error and log as a pair, then reply ephemerally with a generic message. No try/catch/finally (convention, not lint-enforced), no raw `.then()`/`.catch()` chains
- **Ephemeral**: Every user-facing failure reply is ephemeral, via `flags: MessageFlags.Ephemeral` (not the deprecated `ephemeral: true`). Informational empty states (e.g. an empty list) stay public. One exception: after a public `deferReply()` the ephemeral state is fixed at defer time, so the error is a public `editReply(text)` with a generic message (never raw error text). Used by aoc-leaderboard, quote-of-the-day and xkcd. Handlers needing private errors must `deferReply({ flags: MessageFlags.Ephemeral })` up front, which makes the success reply ephemeral too
- **Auto-dismiss**: To delete an interaction reply after a delay, use `autoDismiss(interaction, delayMs)` from `src/shared/discord/auto-dismiss.ts`, not `deleteReply()` with `setTimeout`. Never `deleteReply()` then an ephemeral `followUp()` for a deferred reply (see [error handling](../../docs/reference/08-error-handling.md#exception-errors-after-a-public-deferreply))
- **Top-level command handlers**: Named export `export const execute: SlashCommandHandler` (or a named handler such as `ask8Ball` for leaf commands), `const command: SlashCommand = { data, execute }`, then `export default command`. Tests import the named handler and call it directly, not `command.execute(interaction)`
- **Subcommand modules**: One file per subcommand. `export const execute: SlashCommandHandler`, then `const command: Subcommand = { data, execute }` and `export default command`. The router `command.ts` imports each default object and dispatches by name; subcommand tests import `{ execute }`

## Database (Drizzle)

- **ORM**: [Drizzle](https://orm.drizzle.team/) with PostgreSQL (via `node-postgres`)
- **Migrations**: Create migrations with `pnpm run drizzle:generate`, apply with `pnpm run drizzle:migrate`
- **Schema**: Define in `src/shared/db/schema/schema.ts`; relations in `schema/relations.ts` via `defineRelations`
- **Client**: Import `getDbClient()` from `src/shared/db`
- **Reads**: Use the relational query builder, `db.query.<table>.findFirst()/findMany()` with the object filter shorthand (`where: { id, field: { gt: 0 } }`, `orderBy: { field: 'asc' }`, `columns`) over `.select()`
- **Mutations**: Use `.insert().returning()`, `.update().set()`, `.delete()`, `.onConflictDoUpdate()`; the RQB is read-only
- **Transactions**: Use `db.transaction()` for atomic operations
- **Raw SQL**: Use `sql\`...\``only where the query builder falls short (e.g. incrementing values,`array_append`)

## OpenTelemetry

- **Business conditions are not errors**: not found, expired or not configured outcomes use `warn`/`info`, not `logger.error` or `recordSpanError`
- **Telemetry is compulsory**: Adding telemetry instrumentation is a required step when creating new commands or background tasks. Tracer utilities like `recordSpanError` are no-ops when OTel is disabled, so they have no impact on regular operation.
- See [Telemetry Reference](../../docs/reference/09-telemetry.md) for span lifecycle, attribute namespaces, and tracer API
- See [Why OpenTelemetry](../../docs/explanation/01-architecture.md#why-opentelemetry) for architecture decisions and the wide events pattern

## Testing

- **Framework**: Vitest with coverage
- **Mocking**: MSW for HTTP mocking, vitest-mock-extended for TypeScript mocks (Discord interactions)
- **Database Tests**: Use testcontainers for PostgreSQL with per-file DB isolation
  - Global setup (`test/mocks/database/global-setup.ts`): locally starts a PostgreSQL container and runs `drizzle-kit push` to create the template DB (in CI it pushes to the service container from `DATABASE_URL`)
  - Per-file setup (`test/mocks/database/per-file-db.ts`): creates a unique DB per test file from the template, cleans data before each test via `beforeEach(cleanDb)`
  - Tests hit the real database. Do NOT mock `./utils` functions that wrap DB calls
  - Use `vi.spyOn` only for error-path tests where DB errors cannot be triggered naturally
  - Seed test data using helpers from `test/fixtures/db-seed.ts` (`seedUser`, `seedServerSettings`, `seedReferralCode`, `seedReminder`)
- **Test Structure**: Arrange-Act-Assert pattern
- **Top-level describe**: Each `*.test.ts` file has exactly one top-level `describe` (enforced by oxlint `vitest/require-top-level-describe`), named after the module under test (for example `'8ball'`, `'reminder in'` or `'saveReminder'`). It wraps every test and any per-file `beforeEach`/`afterEach` hooks. Add nested `describe` blocks only where tests naturally group.
- **Test Data**: Use fixtures from `/test/fixtures/`
- **Coverage**: Aim for high coverage but prioritize meaningful tests over 100% coverage
