# Rule: Framework & Library Patterns

## Discord.js Patterns

- **Version**: discord.js v14
- **Commands**: Use `SlashCommandBuilder` from `discord.js` (not `@discordjs/builders`)
- **Interactions**: Handle via `ChatInputCommandInteraction`, `ContextMenuCommandInteraction`
- **Permissions**: Check permissions before executing commands
- **Error Handling**: Wrap work that can fail with `Result.safe`, record the span error and log as a pair, then reply ephemerally with a generic message. No try/catch/finally
- **Ephemeral**: Every user-facing failure reply is ephemeral, via `flags: MessageFlags.Ephemeral` (not the deprecated `ephemeral: true`). Informational empty states (e.g. an empty list) stay public. One exception: after a public `deferReply()` the ephemeral state is fixed at defer time, so the error is a public `editReply(text)` with a generic message (never raw error text). Used by aoc-leaderboard, quote-of-the-day and weather. Handlers needing private errors must `deferReply({ flags: MessageFlags.Ephemeral })` up front, which makes the success reply ephemeral too
- **Top-level command handlers**: Non-exported `const execute: SlashCommandHandler` (or a named handler such as `ask8Ball` for leaf commands), `const command: SlashCommand = { data, execute }`, then `export default command`. Tests call `command.execute(interaction)`
- **Subcommand modules**: One file per subcommand. `export const execute: SlashCommandHandler`, then `const command: Subcommand = { data, execute }` and `export default command`. The router `index.ts` imports the default object and dispatches by name; subcommand tests import `{ execute }`

## Database (Drizzle)

- **ORM**: [Drizzle](https://orm.drizzle.team/) with PostgreSQL (via `node-postgres`)
- **Migrations**: Create migrations with `pnpm run drizzle:generate`, apply with `pnpm run drizzle:migrate`
- **Schema**: Define in `src/clients/db/schema/schema.ts`; relations in `schema/relations.ts` via `defineRelations`
- **Client**: Import from `src/clients` (`getDbClient()`)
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
  - Global setup (`test/mocks/database/globalSetup.ts`): locally starts a PostgreSQL container and runs `drizzle-kit push` to create the template DB (in CI it pushes to the service container from `DATABASE_URL`)
  - Per-file setup (`test/mocks/database/per-file-db.ts`): creates a unique DB per test file from the template, cleans data before each test via `beforeEach(cleanDb)`
  - Tests hit the real database. Do NOT mock `./utils` functions that wrap DB calls
  - Use `vi.spyOn` only for error-path tests where DB errors cannot be triggered naturally
  - Seed test data using helpers from `test/fixtures/db-seed.ts` (`seedUser`, `seedServerSettings`, `seedReferralCode`, `seedReminder`)
- **Test Structure**: Arrange-Act-Assert pattern
- **Test Data**: Use fixtures from `/test/fixtures/`
- **Coverage**: Aim for high coverage but prioritize meaningful tests over 100% coverage
