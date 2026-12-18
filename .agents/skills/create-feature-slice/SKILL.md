---
name: create-feature-slice
description: Add a feature, or a new entry point to an existing feature, in the VAIT bot. Use for a new slash command, admin slash command, context menu command, scheduled job, or message trigger. Covers choosing the slice under src/, the files to create, registration, tests, and database access.
---

# Creating a Feature Slice

A feature lives in one folder, `src/<feature>/`, and owns everything for it: commands, data access, pure helpers and tests. Entry points (slash command, scheduled job, message trigger) are thin and register in `src/commands.ts`, `src/config.ts` or `bin/`.

## When to Use This Skill

- Adding a new feature (new `src/<x>/` slice)
- Adding a new entry point to an existing feature: slash command, admin command, context menu command, scheduled job, or message trigger
- Adding subcommands or options to an existing command (read the slash command section, skip the registration step)

For schema changes and migrations, also load the [drizzle skill](../drizzle/SKILL.md) (installed by `pnpm install`). For docs drift afterwards, use [update-docs](../update-docs/SKILL.md).

## Architecture Rules

- `src/commands.ts` (registries) and `src/config.ts` (message triggers) are the composition root. They import features.
- `src/<feature>/` is a vertical slice. Slices may import `src/shared/` and, sparingly, another slice's `utils.ts` (for example `member/utils`).
- `src/shared/` (`discord`, `db`, `telemetry`, `lib`) never imports a feature, `src/commands.ts` or `src/config.ts`.
- No barrel re-exports and no slice `index.ts`; import from the defining file. `src/shared/db/index.ts` is a real module (defines `getDbClient`), not a barrel.
- Declare new top-level helpers as arrow consts (`export const foo = async () => {...}`), enforced by oxlint `eslint/func-style`.
- The user command and its admin command are two top-level commands, because `setDefaultMemberPermissions` applies per top-level command.

## Step 0: Decide the Slice

1. Pick an existing slice if the behaviour shares data or vocabulary with one (for example a new birthday admin action goes in `src/birthday/admin/`). Otherwise create `src/<kebab-name>/`.
2. List the files you will create, then follow the matching section below.

Slice layout: [project structure](../../../docs/reference/03-project-structure.md).

## Conventions

- Error handling, error slugs and failure replies: [error handling](../../../docs/reference/08-error-handling.md).
- Telemetry is compulsory for every new entry point: [telemetry](../../../docs/reference/09-telemetry.md).
- Database access goes through the slice's `utils.ts`, never `getDbClient()` in a command or job. Discord.js, Drizzle and testing patterns: [patterns](../../rules/patterns.md).
- Writing tests and fixtures: [testing your command](../../../docs/tutorials/developers/03-testing-your-command.md).

## Entry Point: Slash Command

Files: `src/<feature>/command.ts` (+ `command.test.ts`). With subcommands, `command.ts` is the router and each subcommand is its own file with a colocated test.

Templates:

- `templates/simple-command.ts` for a single command
- `templates/subcommand.ts` for the router `command.ts` of a multi-subcommand command
- `templates/subcommand-module.ts` for one subcommand file (exports `execute`, default-exports the `Subcommand`)

Types come from `src/shared/discord/slash-command.ts`. Autocomplete is an optional `autocomplete` handler on the command (see `src/referral/referral-autocomplete.ts`).

Register in `slashCommands` in `src/commands.ts` (alphabetical). Command deployment is a deliberate step (`pnpm run deploy:command`).

Reference: `src/moderation/command.ts` (simple), `src/reminder/` (subcommands plus data access), `src/birthday/command.ts` (router with guild check and error wrapper).

## Entry Point: Admin Slash Command

Files: `src/<feature>/admin/command.ts` plus one file per subcommand in `admin/` (+ tests). Template: `templates/admin-command.ts`.

- Separate top-level command named `<feature>-admin`, with `.setDefaultMemberPermissions(PermissionFlagsBits.Administrator)`.
- The builder permission is only a default that server admins can override, so also check `isAdmin` from `src/shared/discord/permission.ts` in the handler, as `src/birthday/admin/command.ts` does.
- Register in `slashCommands` in `src/commands.ts` (for example `birthdayAdmin`).

## Entry Point: Context Menu Command

Files: `src/<feature>/command.ts`, or `context-menu.ts` when the slice already has a slash command (+ test). Template: `templates/context-menu-command.ts`.

- Types come from `src/shared/discord/context-menu-command.ts`.
- Register in `contextMenuCommands` in `src/commands.ts`. It is currently empty; keep the `ContextMenuCommand[]` type.
- Test with `contextMenuCommandTest` from `test/fixtures/context-menu-command-interaction.ts`.

## Entry Point: Scheduled Job

Files: `bin/<job-name>.ts`, a tsdown entry, a service in `docker-compose.production.yml`, and the slice code it calls. Template: `templates/scheduled-job.ts`. Walkthrough: [scheduled background tasks](../../../docs/tutorials/developers/06-scheduled-background-tasks.md).

- A job is a one-shot process: `loadEnv()`, run, `disconnectDb()` if it touches the DB, `shutdownTelemetry()` from `bin/telemetry.ts`, then `process.exit(code)` (see `bin/birthday-announcements.ts`).
- Put the logic in the slice and import it directly from the job (for example `bin/broadcast-reminder.ts` imports `src/reminder/utils`).
- Add the entry to `entry` in `tsdown.config.mts`: `path.resolve(binPath, '<job-name>.ts')`.
- Add a service to `docker-compose.production.yml` with `command: ['--import', '/app/build/server/telemetry.cjs', '--enable-source-maps', '/app/build/server/<job-name>.cjs']` and `OTEL_SERVICE_NAME=vait-discord-bot-<job-name>` (copy `cleanup-referrals`).
- Scheduling lives on the deployment host (cron), not in this repo. State the intended schedule in the PR.
- Maintenance scripts that are not deployed (for example `bin/build-referral-list.ts`) skip the tsdown and compose steps.

## Entry Point: Message Trigger

Files: the handler in the slice (for example `src/reputation/give-reputation.ts`) and wiring in `src/config.ts`.

- Handlers have the shape `(message: Message<true>) => Promise<void>`, defined by `CommandConfig` in `src/shared/discord/message-processor.ts`.
- Keyword triggers go in `keywordMatchCommands` in `getConfigs()` in `src/config.ts`: `{ matchers: ['keyword'], fn: myHandler }`.
- Ignore bot authors in the handler (`if (message.author.bot) return;`); the message processor owns the root span.
- Other trigger kinds (like the honeypot) are separate `CommandConfig` fields. Inject the handler from `src/config.ts` so `shared/` stays free of feature imports.
