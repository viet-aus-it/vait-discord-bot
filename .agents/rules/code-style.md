# Rule: Code Style & Conventions

## Formatting

- **Indentation**: 2 spaces (no tabs)
- **Quotes**: Single quotes for strings
- **Semicolons**: Always use semicolons
- **Trailing commas**: ES5 style (no trailing commas in function parameters)
- **Line width**: 160 characters maximum
- **Line endings**: LF (Unix-style)

## TypeScript

- **Imports**: Use `import type { ... }` for type-only imports
- **Types**: Prefer explicit types, avoid `any` (use sparingly when absolutely necessary)
- **Strict mode**: Enabled (`strict: true` in tsconfig)
- **Type inference**: Let TypeScript infer when obvious, be explicit when clarity is needed
- **Functions**: Declare as arrow consts (`export const getUser = async (id: string) => {...}`), enforced by oxlint `eslint/func-style: expression`. No exceptions today. If the language genuinely needs a declaration (overloads, generators), add `// oxlint-disable-next-line eslint/func-style -- <why>`

## Naming Conventions

> See also: [`docs/reference/03-project-structure.md`](../../docs/reference/03-project-structure.md)

- **Variables/Functions**: camelCase (`getUserData`, `messageContent`)
- **Types/Interfaces/Classes**: PascalCase (`UserData`, `CommandHandler`)
- **Constants**: UPPER_SNAKE_CASE (`MAX_RETRIES`, `DEFAULT_TIMEOUT`)
- **Files**: kebab-case (`user-reputation.ts`, `fetch-weather.ts`)
- **Test Files**: `.test.ts` suffix (`command.test.ts`), with exactly one top-level `describe` named after the module under test; nested `describe` blocks only where tests naturally group
- **Private members**: Prefix with `_` when needed (`_internalState`)

## Project Structure

> See also: [`docs/reference/03-project-structure.md`](../../docs/reference/03-project-structure.md)

- **Documentation**: `/docs/` (Diataxis framework: tutorials, how-to, reference, explanation)
- **Features**: `/src/[slice]/` (one folder per feature, named after what it does)
  - `command.ts` is the slash command (and router, for multi-subcommand features); `admin/command.ts` where an admin variant exists
  - `utils.ts` for database access and the slice's pure helpers
  - No barrel exports and no slice `index.ts`: import from the file that defines the symbol
  - Features may import other features' files directly (e.g. `member/utils.ts` for `getOrCreateUser`)
- **Composition root**: `/src/commands.ts` (registers `slashCommands` and `contextMenuCommands`) and `/src/config.ts` (message trigger config)
- **Shared**: `/src/shared/` (`discord/`, `db/`, `telemetry/`, `lib/`). Never imports a feature, `commands.ts` or `config.ts`; `bin/main.ts` injects commands and honeypot handlers instead
- **Tests**: Co-located with source files (e.g., `command.test.ts` next to `command.ts`)
- **Fixtures**: `/test/fixtures/` (test data, mock builders, DB seed helpers)
- **Database Mocks**: `/test/mocks/database/` (testcontainer globalSetup, per-file DB isolation)
- **MSW Mocks**: `/test/mocks/msw/` (HTTP mock server setup and handlers)
- **Scripts**: `/scripts/` (command deployment and deletion scripts, onboarding)
- **Bin**: `/bin/` (executable entry points)

## Code Organization

- **Exports**: Default export for main module, named exports for utilities
- **Imports**: Group by external, internal, then types
- **Error Handling**: Use `oxide.ts` Results, either wrap a throwing promise with `Result.safe(promise)` or return `Ok()`/`Err()` explicitly (both encouraged), then use `isErr()`/`unwrapErr()`/`unwrap()`/`unwrapOr`. Avoid raw promise chains (`.then()`/`.catch()`). No try/catch/finally, except `src/shared/discord/auto-dismiss.ts` (see [Error Handling](../../docs/reference/08-error-handling.md#the-auto-dismiss-exception))
- **Top-level command handlers**: Named export `export const execute: SlashCommandHandler` (or a named handler such as `ask8Ball` for leaf commands), `const command: SlashCommand = { data, execute }`, `export default command`. Tests import the named handler and call it directly, not `command.execute(interaction)`
- **Subcommand modules**: `export const execute: SlashCommandHandler`, `const command: Subcommand = { data, execute }`, `export default command`. The router imports the default object; subcommand tests import `{ execute }`
- **Logging**: Use winston logger via `src/shared/telemetry/logger.ts`
- **Comments**: Explain why, not what. The code states what it does; comments justify intent, trade-offs, constraints and edge cases the code cannot show. Keep them to 1-3 lines, and do not reference ticket IDs or people
