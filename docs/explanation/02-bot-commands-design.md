# Bot Commands Design

The rationale behind command categories, the subcommand pattern, and how commands are structured.

## Command Categories

Commands are grouped by purpose to serve the VAIT community:

### Fun Commands

Lightweight commands for community engagement: `8ball`, `allcap`, `cowsay`, `devjoke`, `disclaimer`, `hit`, `insult`, `mock`, `powerball`, `qotd`, `xkcd`.

These commands have no database dependency, making them simple to implement and test. They exist to keep the community chat lively.

`/devjoke` requests one programming joke from [JokeAPI](https://v2.jokeapi.dev/) in safe mode with a five-second timeout. It acknowledges the interaction with a public loading message and replaces it with the joke embed. Two-part jokes use a spoiler for the punchline. On failure, it clears the loading message and sends a private error that disappears after 10 seconds.

`/xkcd` caches the latest comic number for one hour to choose random comics. Requests by number go directly to the [XKCD API](https://xkcd.com/json.html), so a newly published comic is available even if the random selection cache is older.

### Community Utilities

Database-backed features that provide ongoing value: `rep` (the reputation module), `referral`, `reminder`, `birthday`.

These commands persist state across sessions. The reputation system encourages positive interactions, referrals share value within the community, reminders provide personal utility, and birthdays are announced to the server.

`/rep give-thread` uses the current thread's membership so participants can recognise the group with one command. The database commits the once-per-member, per-thread allowance with the reputation increments and audit entries. If posting the public summary fails after the commit, the award still counts.

External-API utilities: `weather` (fetched via `wretch` in `fetch-weather.ts`, see [Weather](#weather)) and `aoc-leaderboard`. They hold no per-user state of their own, so they are not database-backed.

### Weather

The weather command is stateless. It sends explicit searches to the [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api) and uses the first ranked result. A multiword search with no comma and no matches is retried once with a comma before the final word. Omitted or blank searches use fixed Melbourne coordinates. The [Open-Meteo Forecast API](https://open-meteo.com/en/docs) supplies current conditions, hourly visibility and a three-day forecast in the location's time zone. The embed converts units and adds weather labels and icons.

Weather data come from [Open-Meteo](https://open-meteo.com/), and location data come from [GeoNames](https://www.geonames.org/) via Open-Meteo. The [data licence](https://open-meteo.com/en/licence) is CC BY 4.0. The public endpoints used by the bot are for non-commercial use only, subject to the [Free API terms and call limits](https://open-meteo.com/en/terms). Commercial deployments require separate API access.

### Moderation

Admin-only commands for server management: `removeuserbyrole`, `server-settings` (reminder channel, honeypot channel, AoC settings), `birthday-admin` (birthday channel, stats and manual runs), `autobump-threads` (add, list and remove auto-bumped threads).

These require permission checks before execution and affect server-wide configuration.

## The Subcommand Pattern

Commands with multiple related operations use [discord.js](https://discord.js.org/) subcommands rather than separate top-level commands. This keeps the command namespace clean and groups related functionality.

**When to use subcommands:**

- The operations share a domain (e.g. `rep`: check, give, take, set, leaderboard)
- The operations share utility functions or database models
- Grouping improves discoverability for users

**When to keep commands separate:**

- The command does one thing only (e.g. `8ball`, `cowsay`)
- The operations are unrelated

Current commands using subcommands: `rep` (5 subcommands), `referral` (5: new, random, list, update, delete), `reminder` (5), `birthday` (4), `birthday-admin` (8), `autobump-threads` (3), `server-settings` (3).

## Command Interface Design

Every command implements the `SlashCommand` interface:

```typescript
interface SlashCommand {
  data: SlashCommandOptionsOnlyBuilder | SlashCommandSubcommandsOnlyBuilder;
  execute: SlashCommandHandler;
  autocomplete?: AutocompleteHandler;
}
```

The `data` field uses [discord.js builders](https://discord.js.org/docs/packages/builders/main) to define the command name, description, options, and permissions. The `execute` field is the async handler that processes the interaction.

Subcommands implement a separate `Subcommand` interface with a `SlashCommandSubcommandBuilder` for their data field. Their module shape differs from top-level commands: a subcommand file exports its `execute` by name and default-exports the `Subcommand`, so the router can dispatch to the default object while the subcommand's test imports `{ execute }` directly.

## Context Menu Commands

The bot also supports context menu commands (right-click actions on messages or users) via the `ContextMenuCommand` interface. These are registered separately, via `contextMenuCommands` in `src/commands.ts`. Currently no context menu commands are defined, but the infrastructure is in place.

## Design Decisions

- **One directory per feature**: `src/<slice>/` keeps a feature, its data access, and its tests together, and the command definition is always `command.ts`
- **Co-located tests**: tests live next to the code they test, not in a separate tree
- **Default exports for commands**: the main `SlashCommand` object is the default export, top-level handlers are also named exports (tests import and call the handler directly, not `command.execute`), subcommand modules export `execute` by name, and utility functions use named exports
- **Result types over exceptions**: errors are handled with oxide.ts rather than try/catch or raw `.then()`/`.catch()` chains; callers either wrap a throwing promise with `Result.safe(...)` or return `Ok()`/`Err()` explicitly from a function typed `Result<T, Error>` (both are encouraged), so error paths are handled explicitly at the call site
- **Lazy user creation**: database-backed commands create user records on first interaction rather than requiring pre-registration
