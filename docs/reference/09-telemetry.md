# Telemetry

Reference for the bot's [OpenTelemetry](https://opentelemetry.io/) (OTel) instrumentation. See [Why OpenTelemetry](../explanation/01-architecture.md#why-opentelemetry) for the design rationale.

Axiom receives traces and logs through the OTLP exporters in `bin/telemetry.ts` (enabled by `ENABLE_OTEL`). In production the exporters send Axiom auth headers, spans go through `FilteringSpanProcessor` and logs are batched.

## Tracer Utilities (`src/shared/telemetry/tracer.ts`)

| Export                          | Description                                                                                                                                                             |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tracer`                        | The OTel tracer instance, used to create spans via `tracer.startActiveSpan()`                                                                                           |
| `recordSpanError(error, slug)`  | Records an error on the active span: sets status to ERROR (with `String(error)` as the status message) and `error.type` to the given slug. No-op when OTel is disabled. |
| `setSpanAttributes(attributes)` | Sets multiple attributes on the active span in one call. Accepts OTel `Attributes`. No-op when OTel is disabled.                                                        |

## Span Lifecycle

- Every span opened with `tracer.startActiveSpan()` **must** be ended gracefully via `span.end()`.
- Wrap the span callback body in `Result.safe` so `span.end()` always runs without `try/finally`. Extract the logic into a named function at module level. The sole exception is `src/shared/discord/auto-dismiss.ts`, which uses `try/catch/finally` (see [Error Handling](./08-error-handling.md#the-auto-dismiss-exception)).
- Calling `process.exit()` in a script before `span.end()` will drop the span. It will never be exported. In bin scripts, return an exit code from the span callback and call `process.exit()` after the span ends.
- In production, background tasks use `BatchSpanProcessor`, which buffers spans and flushes on shutdown. `bin/telemetry.ts` exports `shutdownTelemetry()`. The single SIGTERM handler lives in `bin/main.ts` (a `process.on` event listener, not try/catch): it awaits `shutdownTelemetry()` so buffered spans flush, then exits.

```typescript
// Long-running process (bot, server)
const handleOperation = async (span: Span) => {
  span.setAttribute('bot.key', 'value');
  const op = await Result.safe(doWork());
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-operation-failed');
    return;
  }
  // ... use op.unwrap()
};

return tracer.startActiveSpan('operationName', async (span) => {
  await Result.safe(handleOperation(span));
  span.end();
});

// Bin script (exits after completion)
const result = await tracer.startActiveSpan('taskName', async (span) => {
  const op = await Result.safe(handleTask(span));
  span.end();
  return op;
});
const exitCode = result.unwrapOr(1);
process.exit(exitCode);
```

## Attribute Namespaces

Prefer constants from [`@opentelemetry/semantic-conventions`](https://opentelemetry.io/docs/specs/semconv/) when the attribute matches an existing convention. For custom attributes:

| Namespace     | Usage                                                                                               | Examples                                                                                           |
| ------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| OTel standard | Attributes defined in the [OTel Semantic Conventions](https://opentelemetry.io/docs/specs/semconv/) | `enduser.id`, `error.type`                                                                         |
| `error.*`     | Error classification. `error.type` is the slug                                                      | `error.type=err-weather-fetch-failed`                                                              |
| `discord.*`   | Data received from the Discord API                                                                  | `discord.guild.id`, `discord.channel.id`, `discord.message.id`, `discord.interaction.type`         |
| `bot.*`       | Bot-specific logic and state                                                                        | `bot.command.name`, `bot.message.processed`, `bot.message.honeypot`, `bot.rep.*`, `bot.reminder.*` |

Business conditions (empty lists, missing config, duplicate entries) are logged at `warn`/`info` and do NOT become error spans.

## Span Enrichment

Command handlers enrich the wide event span with domain-specific attributes via `setSpanAttributes()`. Errors caught internally (via `Result.safe`) are recorded on the span with `recordSpanError()` so they appear in OTel even when the handler replies gracefully to the user.

### Interaction Processor (set on every command span)

| Attribute                  | Description                                                 |
| -------------------------- | ----------------------------------------------------------- |
| `enduser.id`               | Discord user ID of the invoking user                        |
| `discord.guild.id`         | Guild where the interaction occurred                        |
| `discord.channel.id`       | Channel where the interaction occurred                      |
| `bot.command.name`         | Slash command name                                          |
| `discord.interaction.type` | `chatInputCommand`, `contextMenuCommand`, or `autocomplete` |

When a handler throws out of `execute` or `autocomplete`, the processor calls `recordSpanError` with a dynamic slug: `err-command-<name>-failed`, `err-contextmenu-<name>-failed` or `err-autocomplete-<name>-failed`.

### Command-Specific Attributes

| Command                           | Attributes                                                                                                            |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **reputation** (give/set/take)    | `bot.rep.actor_user_id`, `bot.rep.target_user_id`, `bot.rep.new_value`                                                |
| **reputation** (give-thread)      | `bot.rep.actor_user_id`, `bot.rep.thread_id`, `bot.rep.recipient_count`, `bot.rep.success`, `bot.rep.already_awarded` |
| **reputation** (reset-thread)     | `bot.rep.actor_user_id`, `bot.rep.thread_id`, `bot.rep.deleted_count`, `bot.rep.success`                              |
| **reputation** (check)            | `bot.rep.actor_user_id`, `bot.rep.value`                                                                              |
| **reputation** (leaderboard)      | `bot.rep.leaderboard_size`, `bot.rep.result_count`                                                                    |
| **reminder** (in/on)              | `bot.reminder.target_timestamp`                                                                                       |
| **reminder** (list)               | `bot.reminder.count`                                                                                                  |
| **reminder** (delete/update)      | `bot.reminder.id`                                                                                                     |
| **referral** (new/delete/update)  | `bot.referral.service`                                                                                                |
| **referral** (list)               | `bot.referral.count`                                                                                                  |
| **referral** (random)             | `bot.referral.service`, `bot.referral.count`                                                                          |
| **weather**                       | `bot.weather.location`                                                                                                |
| **aoc-leaderboard**               | `bot.aoc.cached`                                                                                                      |
| **server-settings**               | `bot.settings.type`, `bot.settings.channel_id`                                                                        |
| **autobump-threads** (add/remove) | `bot.autobump.thread_id`                                                                                              |
| **autobump-threads** (list)       | `bot.autobump.thread_count`                                                                                           |
| **moderate-users**                | `bot.moderate.role_id`, `bot.moderate.members_removed`                                                                |
| **broadcast-reminder** (job)      | `bot.reminder.query_time`                                                                                             |
| **autobump** (job)                | `bot.autobump.thread_count`                                                                                           |

### Weather command

`bot.weather.location` records the trimmed location query or Melbourne when omitted. Geocoding, forecast and response validation failures share `err-weather-fetch-failed` on the interaction span. A location with no match is a business condition: it logs a warning and sets no error identifier.

### Developer joke command

`/devjoke` sets `bot.devjoke.success` to `true` after the public embed reply succeeds. It records `err-devjoke-fetch-failed` on the interaction span for [JokeAPI](https://v2.jokeapi.dev/) request and response validation failures.

### XKCD command

| Attribute                   | Description                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------- |
| `bot.xkcd.mode`             | `random` or `specific`                                                                      |
| `bot.xkcd.requested_number` | Requested comic number for specific lookups                                                 |
| `bot.xkcd.success`          | `true` after the embed reply succeeds, `false` for handled validation or retrieval failures |
| `bot.xkcd.comic_number`     | Comic number included in a successful reply                                                 |

The command records `err-xkcd-fetch-failed` for retrieval exceptions, including timeouts and invalid API responses. Validation and comic-not-found errors set `bot.xkcd.success` to `false` without setting an error identifier. Exceptions that escape the handler use the interaction processor's `err-command-xkcd-failed` identifier.

### Birthday commands and scheduled runs

Birthday commands use the interaction span and its invoker ID. They add `bot.birthday.*` attributes: `success`, `skipped`, `skip_reason`, `mode`, `eligible_count`, `registration_count`, `removed_count`, `upcoming_count`, `registration_exists`, `birth_year_provided`, `age_display_enabled` and `announcement_channel_id`. The registration lookup happens after a valid modal submission is acknowledged. The scheduled job uses a root span and one child span per configured guild, with the guild ID and scheduled mode. Scheduled invocations have no user ID.

Birthday operation failures pass the original error to `recordSpanError()` and log the error with context. The helper sets the error type and uses the error string as span status text. The feature does not add birth values as dedicated attributes. Raw database errors can include query parameters, so failed writes can expose registration values in diagnostics. Delayed reply deletion ignores an already-deleted Discord message and otherwise records a fixed error description and logs the Discord error code.

### Message Processor (set on every message span)

| Attribute                      | Description                                                  |
| ------------------------------ | ------------------------------------------------------------ |
| `enduser.id`                   | Discord user ID of the message author                        |
| `discord.guild.id`             | Guild where the message was sent                             |
| `discord.channel.id`           | Channel where the message was sent                           |
| `discord.message.id`           | Discord message ID                                           |
| `bot.message.processed`        | Whether any keyword matched                                  |
| `bot.message.fromBot`          | `true` when the message author is a bot (processing skipped) |
| `bot.message.matched_keywords` | Comma-separated list of matched keywords (when processed)    |
| `bot.message.honeypot`         | `true` when the message was in a honeypot channel            |

### Message Handler Attributes

| Handler                     | Attributes                                       |
| --------------------------- | ------------------------------------------------ |
| **thankUserInMessage**      | `bot.rep.actor_user_id`, `bot.rep.mention_count` |
| **honeypot trigger**        | `bot.honeypot.user_id`, `bot.honeypot.timestamp` |
| **loadHoneypots** (startup) | `bot.honeypot.channel_count`                     |

## Fatal Process Signals

Uncaught exceptions and unhandled rejections crash the process. Handlers registered before `main()` emit a fatal span so the crash is visible in OTel, log it, flush telemetry, then exit with code 1:

| Event                | Span name                   | `error.type`              |
| -------------------- | --------------------------- | ------------------------- |
| `uncaughtException`  | `fatal-uncaught-exception`  | `err-uncaught-exception`  |
| `unhandledRejection` | `fatal-unhandled-rejection` | `err-unhandled-rejection` |

Both use `recordSpanError` (no `span.recordException`, matching the internal error path) and call `shutdownTelemetry().finally(() => process.exit(1))` so the buffered span is flushed before exit. Pre-boot env failures (`loadEnv` throwing at module scope in `bin/telemetry.ts`/`src/shared/telemetry/logger.ts`) cannot reach these handlers; they fail to stderr only. See [Error Handling](./08-error-handling.md#pre-boot-env-failure).

## FilteringSpanProcessor (`src/shared/telemetry/filtering-span-processor.ts`)

Tail-based sampling that decides after a span ends whether to export it. It is only used when `NODE_ENV === 'production'` (wrapping a `BatchSpanProcessor`, with logs on `BatchLogRecordProcessor`). Otherwise `bin/telemetry.ts` uses an unfiltered `SimpleSpanProcessor`, so every span is exported:

| Rule                 | Condition                         | Action                 |
| -------------------- | --------------------------------- | ---------------------- |
| Unprocessed messages | `bot.message.processed === false` | Dropped entirely       |
| Errors               | Span status is ERROR              | Always exported (100%) |
| Success              | Everything else                   | Sampled at 1%          |

Sampling is deterministic per trace ID; the same trace always gets the same sampling decision across restarts.
