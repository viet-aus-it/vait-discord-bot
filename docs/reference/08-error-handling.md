# Error Handling

Error handling APIs and conventions used in the VAIT Discord Bot.

## Result Types

Errors are handled with [oxide.ts](https://www.npmjs.com/package/oxide.ts). Both styles are encouraged:

- Wrap a promise that may throw with `Result.safe(...)` and branch on the result
- Return `Ok(value)` or `Err(error)` explicitly from a function typed `Result<T, Error>`

```typescript
import { Err, Ok, Result } from 'oxide.ts';
```

### Result API

| Method                   | Description                                         |
| ------------------------ | --------------------------------------------------- |
| `Result.safe(promise)`   | Awaits the promise and captures a throw as an `Err` |
| `Ok(value)`              | Builds a successful result                          |
| `Err(error)`             | Builds a failed result                              |
| `result.isOk()`          | Returns `true` if the result is Ok                  |
| `result.isErr()`         | Returns `true` if the result is Err                 |
| `result.unwrap()`        | Extract the Ok value (throws if Err)                |
| `result.unwrapErr()`     | Extract the Err value (throws if Ok)                |
| `result.unwrapOr(value)` | Extract the Ok value, or the fallback if Err        |

### Examples

Wrapping a throwing promise with `Result.safe`:

```typescript
const fetchData = async (id: string): Promise<Data> => {
  return db.query.data.findFirst({ where: { id } });
};

const op = await Result.safe(fetchData('123'));
if (op.isErr()) {
  // handle op.unwrapErr()
  return;
}
const data = op.unwrap();
```

Returning `Ok`/`Err` explicitly:

```typescript
const parseDelay = (input: string): Result<number, Error> => {
  const ms = Number(input);
  if (!Number.isFinite(ms) || ms <= 0) {
    return Err(new Error(`Invalid delay: ${input}`));
  }
  return Ok(ms);
};

const delay = parseDelay('5000');
if (delay.isErr()) {
  // handle delay.unwrapErr()
  return;
}
```

## Logger

Errors are logged via [Winston](https://www.npmjs.com/package/winston) using `src/shared/telemetry/logger.ts`.

```typescript
import { logger } from '../shared/telemetry/logger';
```

### Log Methods

| Method                     | Level | Description                    |
| -------------------------- | ----- | ------------------------------ |
| `logger.debug(msg, meta?)` | debug | Detailed debugging information |
| `logger.info(msg, meta?)`  | info  | General operational events     |
| `logger.warn(msg, meta?)`  | warn  | Potential issues               |
| `logger.error(msg, meta?)` | error | Failures requiring attention   |

### Transports

| Environment | Transports                                                                        |
| ----------- | --------------------------------------------------------------------------------- |
| Development | Console with pretty-printing and colours (debug level)                            |
| Production  | Console with JSON output (info level), including exception and rejection handlers |

The logger has no Axiom transport. Logs and traces reach [Axiom](https://axiom.co/) through the OTLP exporters configured in `bin/telemetry.ts`. See [Telemetry](./09-telemetry.md).

## No try/catch/finally or promise chains

Use [oxide.ts](https://www.npmjs.com/package/oxide.ts) instead: wrap throwing promises with `Result.safe`, or return `Ok()`/`Err()` explicitly, then branch on `isErr()`. Avoid `try`/`catch`/`finally` and raw promise chains (`.then()`/`.catch()`). There is one exception.

### The auto-dismiss exception

`src/shared/discord/auto-dismiss.ts` schedules a detached, unref'd timer that deletes an interaction reply after a delay. It keeps a `try`/`catch`/`finally` because:

- The span opened in the timer callback must be ended whatever the outcome, and the `finally` guarantees `span.end()` runs on every path, including the early return.
- The `catch` inspects the original error to treat Discord's `UnknownMessage` (the reply was already dismissed) as a silent no-op, and otherwise records a span error and logs a warning.
- It never surfaces errors to users: there is no interaction left to reply to, so the failure is telemetry and logs only.

Do not copy this pattern into handlers. Anything that replies to a user uses `Result.safe`.

To dismiss or clean up an interaction reply after a delay, call `autoDismiss(interaction, delayMs)` rather than hand-rolling `deleteReply()` with `setTimeout`. It runs the delete in a detached, unref'd timer inside its own span, ignores an already-deleted message, and logs other failures without surfacing them to users. Never `deleteReply()` then send an ephemeral `followUp()` for a deferred reply, see [the deferred reply exception](#exception-errors-after-a-public-deferreply).

### Process-level handlers

`uncaughtException`, `unhandledRejection` and `SIGTERM` handlers in `bin/main.ts` are event listeners registered with `process.on`, not try/catch. They are the last line of defence, not a substitute for `Result.safe` in handlers.

## Failure Handling in Handlers

Handlers that can fail follow one shape:

- Wrap the work with `Result.safe`
- On `isErr()`, record the span error and log it as a pair, then reply with a generic ephemeral message and return
- Business conditions (not found, expired, not configured) are not failures: log at `warn`/`info`, create no error span, and reply as appropriate for the condition

### Expected outcomes vs failures

- Return a plain value (for example `undefined` for "no such comic") for expected outcomes. Throw a plain `Error` only for real failures.
- Do not define custom `Error` subclasses or branch on `instanceof` for our own types.
- Wrap each fallible step in its own `Result.safe` when the handler needs to know which step failed. The call site identifies the stage, and `error.name` (`TimeoutError`, `ZodError`) distinguishes the kind. wretch HTTP failures are a plain `Error` with a `status` property to log.

## Span Error Recording

When a command handler catches an error internally (via `Result.safe`), it must record the error on the active OTel span so it appears in traces. Use `recordSpanError` from `src/shared/telemetry/tracer.ts` before logging.

```typescript
import { MessageFlags } from 'discord.js';

import { recordSpanError } from '../shared/telemetry/tracer';

if (op.isErr()) {
  recordSpanError(op.unwrapErr(), 'err-command-action-failed');
  logger.error('[command]: Error message', op.unwrapErr());
  await interaction.reply({ content: 'Something went wrong.', flags: MessageFlags.Ephemeral });
  return;
}
```

Error slugs inside handlers follow `err-<command>-<action>-failed` (e.g., `err-reminder-in-failed`, `err-referral-delete-failed`). `src/shared/discord/interaction-processor.ts` emits dynamic slugs when a handler throws out of `execute` or `autocomplete`: `err-command-<name>-failed`, `err-contextmenu-<name>-failed` and `err-autocomplete-<name>-failed`. A few older slugs (`err-keyword-processing-failed`, `err-fetch-message-failed`) do not follow the pattern. See [Telemetry](./09-telemetry.md) for the full attribute reference.

### Business conditions are not errors

Conditions that look like failures but are normal user-facing outcomes must use `warn` or `info`, NOT `logger.error`, and must NOT create an error span. Examples: empty autobump list, duplicate referral code, server not configured, blank message to expand. Every `logger.error` in `src/`/`bin/` must sit next to a `recordSpanError` call (real failure); business conditions are the documented exception.

This follows the OpenTelemetry [recording errors](https://opentelemetry.io/docs/specs/semconv/general/recording-errors/) semantic convention: errors that are handled (allowing the operation to complete gracefully) are not recorded as error spans, and successful operations carry no `error.type` attribute. Only real failures set the span status to `Error` and `error.type`.

## Fatal Process Signals

Uncaught exceptions and unhandled rejections are recorded as fatal spans (`fatal-uncaught-exception`, `fatal-unhandled-rejection`) by `process.on` event listeners in `bin/main.ts` (not try/catch), then the process exits with code 1. See [Telemetry](./09-telemetry.md#fatal-process-signals).

## Pre-boot Env Failure

`loadEnv()` runs at module scope of `bin/telemetry.ts` and `src/shared/telemetry/logger.ts` before the fatal handlers exist. If env validation fails there, the process dies during import and only the `console.error` in `src/shared/lib/load-env.ts` reaches stderr. This is intentional and the only pre-boot mechanism: do not try to route it through `uncaughtException` handlers or OTel, they are not registered yet.

## Discord Error Replies

Every user-facing failure reply is ephemeral, so only the invoking user sees it. Informational empty states (for example an empty list) are not failures and stay public. Use `flags: MessageFlags.Ephemeral`, not the deprecated `ephemeral: true` option:

```typescript
import { MessageFlags } from 'discord.js';

await interaction.reply({ content: 'Something went wrong.', flags: MessageFlags.Ephemeral });
```

### Exception: errors after a public deferReply

Discord fixes a message's ephemeral state when the deferred reply is created ("an existing message's ephemeral state cannot be changed"). After a public `deferReply()`, the error is therefore sent as a public `editReply(text)` with a generic, user-safe message, never raw error text. Do not `deleteReply()` then send an ephemeral `followUp()`. The commands that use this exception are `aoc-leaderboard`, `quote-of-the-day` and `xkcd`.

```typescript
await interaction.deferReply();
// ...work fails
await interaction.editReply('Something went wrong.');
```

Handlers that need private errors must `deferReply({ flags: MessageFlags.Ephemeral })` up front, which makes the success reply ephemeral too.

See [Bot Commands Design](../explanation/02-bot-commands-design.md) for the design rationale behind error handling choices.
