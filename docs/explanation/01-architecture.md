# Architecture

Design decisions and rationale behind the VAIT Discord Bot's structure.

## Why Modular Commands

The bot uses a modular, command-based architecture where each slash command is a self-contained directory. This was chosen over a monolithic handler because:

- **Isolation**: each command can be developed, tested, and reviewed independently
- **Discoverability**: new contributors can find and understand a command by looking at one directory
- **Scalability**: adding a command does not require modifying shared logic, only registering it in the index

See [Project Structure](../reference/03-project-structure.md) and [Command Interfaces](../reference/06-command-interfaces.md) for the factual layout and API reference.

## Why the Subcommand Pattern

Complex features like `rep` (the reputation module, 5 operations) and `reminder` (5 operations) use [discord.js](https://discord.js.org/) subcommands rather than separate top-level commands. This keeps the Discord command namespace clean and groups related functionality under a single entry point for users.

The trade-off is that the parent command needs a routing function to dispatch to subcommands, but this is a small cost compared to polluting the global command list.

See [Bot Commands Design](./02-bot-commands-design.md) for the full categorisation of commands.

## Why Drizzle ORM

[Drizzle](https://orm.drizzle.team/) was chosen as the ORM for its lightweight, type-safe query builder that maps closely to SQL without a code generation step. The schema is plain TypeScript, with no compilation or binary engine required.

The database client uses a singleton pattern with lazy initialisation. This means the Drizzle instance is only created when the first database query is made, avoiding unnecessary connections during bot startup for commands that do not use the database.

## Why Result Types Over Exceptions

Functions throw on failure, and callers wrap the promise with `Result.safe` from [oxide.ts](https://www.npmjs.com/package/oxide.ts) rather than using try/catch. The failure is captured as an `Err` and handled explicitly at the call site. The `Ok()` and `Err()` constructors are not used.

The trade-off is an extra check at call sites (`isErr()`, then `unwrapErr()`/`unwrap()`), but this is preferable to unhandled exceptions crashing the bot process. Errors are logged via [Winston](https://www.npmjs.com/package/winston), and user-facing error messages are sent as ephemeral Discord replies (the exception is a deferred public reply, which cannot become ephemeral, so errors there are edited in place with a generic message; see the [error handling reference](../reference/08-error-handling.md)).

See [Error Handling](../reference/08-error-handling.md) for the API reference.

## Why Lazy User Creation

Database-backed commands (reputation, referral, reminder) create user records on first interaction rather than requiring pre-registration. This was chosen because Discord does not provide a reliable "user joined" event for all cases, and requiring users to register before using the bot would add friction.

The `getOrCreateUser` pattern (find or create) trades a potential extra database read for a simpler user experience.

## Why Winston with Axiom

Logging uses [Winston](https://www.npmjs.com/package/winston) with a Console transport only (`src/utils/logger.ts`). Shipping logs to [Axiom](https://axiom.co/) is handled by the OTLP exporters configured in `bin/telemetry.ts`, so development needs no external dependencies while production gets searchable, persistent logs.

When OpenTelemetry is enabled (`ENABLE_OTEL=true`), `@opentelemetry/instrumentation-winston` (bundled in auto-instrumentations) patches Winston to send logs through the OTel pipeline. There is no direct Axiom transport, so with OTel disabled logs go to the console only.

## Why OpenTelemetry

The bot uses [OpenTelemetry](https://opentelemetry.io/) (OTel) for instrumenting, generating, collecting and exporting telemetry data (like traces, metrics and logs). OTel is a vendor-neutral observability standard; telemetry data can be exported to any compatible backend without changing application code.

This was chosen over vendor-specific SDKs (e.g., Axiom's own SDK) because:

- **Vendor independence**: switching backends (Axiom, Grafana, Datadog) requires only a config change, not a complete code rewrite, as long as the provider accepts the [OpenTelemetry Protocol](https://opentelemetry.io/docs/specs/otlp/) (or OTLP)
- **Standardised semantic conventions**: attributes like `enduser.id` and `error.type` follow an industry standard, making traces readable by anyone familiar with OTel

Locally, [otel-desktop-viewer](https://github.com/CtrlSpice/otel-desktop-viewer) provides a lightweight trace viewer with span graph visualisation. In production, traces export to [Axiom](https://axiom.co/) for centralised observability. The `FilteringSpanProcessor` reduces production costs by dropping unprocessed messages entirely and sampling success spans at 1%, while always exporting error spans.

OTel is disabled by default (`ENABLE_OTEL=false`) and has no impact on bot behaviour when off.

### Why Wide Events over Deep Traces

The bot follows the "wide events" approach to tracing, one rich span per unit of work rather than deep span hierarchies with many child spans.

Each entrypoint (`processInteraction` for Discord commands, `processMessage` for message handlers, or a bin script's `main` function) creates a single root span. The event handlers in `bin/main.ts` wrap their callbacks in `ROOT_CONTEXT` so each unit of work starts from a pristine root context, unaffected by any span context inherited from the bot's startup async scope (e.g. the Discord gateway connection). Individual command handlers then enrich that span with domain-specific attributes (e.g., `bot.rep.new_value`, `bot.weather.location`) via `setSpanAttributes()`, and record errors on the span via `recordSpanError()`. Fatal crashes (uncaught exceptions, unhandled rejections) get their own `fatal-*` spans before the process exits. The birthday job also creates a child span per guild, and delayed reply deletion uses a child span using the originating interaction as parent context.

Auto-instrumentation (`@opentelemetry/auto-instrumentations-node`) automatically captures PostgreSQL queries (via the pg driver, used by Drizzle) and Node.js HTTP calls as child spans beneath the wide root span, providing low-level timing without any manual instrumentation code.

See [Telemetry Reference](../reference/09-telemetry.md) for the full attribute namespace table, span lifecycle rules, and `FilteringSpanProcessor` sampling behaviour.

### References

- [A Practitioner's Guide to Wide Events](https://jeremymorrell.dev/blog/a-practitioners-guide-to-wide-events/)
- [All You Need Is Wide Events, Not Metrics](https://isburmistrov.substack.com/p/all-you-need-is-wide-events-not-metrics)
- [Observability Wide Events 101](https://boristane.com/blog/observability-wide-events-101/)
- [Is It Time to Version Observability?](https://charity.wtf/2024/08/07/is-it-time-to-version-observability-signs-point-to-yes/)
- [One Key Difference: Observability 1.0 vs 2.0](https://www.honeycomb.io/blog/one-key-difference-observability1dot0-2dot0)
- [AWS: Instrumenting Distributed Systems](https://aws.amazon.com/builders-library/instrumenting-distributed-systems-for-operational-visibility/)

## Why In-Memory Caching for Honeypot

The honeypot feature checks every incoming message to see if it was posted in a honeypot channel. Querying the database on every message would be expensive, so honeypot channels are loaded from the database into an in-memory `Map<guildId, channelId>` at startup. The map is updated immediately when an admin sets a new honeypot channel via the slash command, so changes take effect without a bot restart.

The trade-off is that the in-memory state can drift if the database is modified outside the bot process, but this is acceptable because the only writer is the bot's own slash command.

## Deployment Model

The bot runs as a single [Node.js](https://nodejs.org/) process in a [Docker](https://www.docker.com/) container with a PostgreSQL connection configured through `DATABASE_URL`. Production Compose defines one-shot jobs separately from the long-running bot. Command registration is a separate step (`pnpm run deploy:command`) because the Discord API rate-limits registration calls, so commands should only be deployed when their definition changes, not on every bot restart.
