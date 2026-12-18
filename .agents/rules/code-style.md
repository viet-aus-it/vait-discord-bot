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

## Naming Conventions

> See also: [`docs/reference/03-project-structure.md`](../../docs/reference/03-project-structure.md)

- **Variables/Functions**: camelCase (`getUserData`, `messageContent`)
- **Types/Interfaces/Classes**: PascalCase (`UserData`, `CommandHandler`)
- **Constants**: UPPER_SNAKE_CASE (`MAX_RETRIES`, `DEFAULT_TIMEOUT`)
- **Files**: kebab-case (`user-reputation.ts`, `fetch-weather.ts`)
- **Test Files**: `.test.ts` suffix (`index.test.ts`), with exactly one top-level `describe` named after the module under test; nested `describe` blocks only where tests naturally group
- **Private members**: Prefix with `_` when needed (`_internalState`)

## Project Structure

> See also: [`docs/reference/03-project-structure.md`](../../docs/reference/03-project-structure.md)

- **Documentation**: `/docs/` (Diataxis framework: tutorials, how-to, reference, explanation)
- **Slash Commands**: `/src/slash-commands/[command-name]/index.ts`
  - Each command in its own directory, with `builder.ts` (types) and `index.ts` (exports the `commands` array) at the top level
  - Main export is the command definition
  - Helper functions in same directory or utilities
- **Context Menu Commands**: `/src/context-menu-commands/` (flat: `builder.ts` and `index.ts` exporting `commands`; no per-command directories yet)
- **Utilities**: `/src/utils/` (shared helper functions)
- **Clients**: `/src/clients/` (database, discord client initialisation)
- **Tests**: Co-located with source files (e.g., `index.test.ts` next to `index.ts`)
- **Fixtures**: `/test/fixtures/` (test data, mock builders, DB seed helpers)
- **Database Mocks**: `/test/mocks/database/` (testcontainer globalSetup, per-file DB isolation)
- **MSW Mocks**: `/test/mocks/msw/` (HTTP mock server setup and handlers)
- **Scripts**: `/scripts/` (command deployment and deletion scripts, onboarding)
- **Bin**: `/bin/` (executable entry points)

## Code Organization

- **Exports**: Default export for main module, named exports for utilities
- **Imports**: Group by external, internal, then types
- **Error Handling**: Functions throw; callers wrap with `Result.safe(promise)` from `oxide.ts`, then use `isErr()`/`unwrapErr()`/`unwrap()`/`unwrapOr`. Do not use `Ok()`/`Err()` constructors. No try/catch/finally, except `src/utils/auto-dismiss.ts` (see [Error Handling](../../docs/reference/08-error-handling.md#the-auto-dismiss-exception))
- **Top-level command handlers**: Named export `export const execute: SlashCommandHandler` (or a named handler such as `ask8Ball` for leaf commands), `const command: SlashCommand = { data, execute }`, `export default command`. Tests import the named handler and call it directly, not `command.execute(interaction)`
- **Subcommand modules**: `export const execute: SlashCommandHandler`, `const command: Subcommand = { data, execute }`, `export default command`. The router imports the default object; subcommand tests import `{ execute }`
- **Function style**: Standalone functions use `function` declarations (`export async function fetchComic(...)`). Typed handler bindings (`export const execute: SlashCommandHandler = async (interaction) => ...`) and inline callbacks (`.map((item) => ...)`) stay as arrow functions. Do not convert existing arrows that carry a type annotation on the binding
- **Logging**: Use winston logger via `src/utils/logger.ts`
- **Comments**: Explain why, not what. The code states what it does; comments justify intent, trade-offs, constraints and edge cases the code cannot show. Keep them to 1-3 lines, and do not reference ticket IDs or people
