# Command Interfaces

API reference for the command type system used to define slash commands, subcommands, and context menu commands.

All interfaces are defined in `src/shared/discord/slash-command.ts` and `src/shared/discord/context-menu-command.ts`.

## SlashCommand

The primary interface for top-level slash commands.

```typescript
interface SlashCommand {
  data: SlashCommandOptionsOnlyBuilder | SlashCommandSubcommandsOnlyBuilder;
  execute: SlashCommandHandler;
  autocomplete?: AutocompleteHandler;
}
```

| Property       | Type                                                                   | Required | Description                                                                                   |
| -------------- | ---------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------- |
| `data`         | `SlashCommandOptionsOnlyBuilder \| SlashCommandSubcommandsOnlyBuilder` | Yes      | [discord.js](https://discord.js.org/) builder defining command name, description, and options |
| `execute`      | `(interaction: ChatInputCommandInteraction) => Promise<void>`          | Yes      | Async handler called when the command is invoked                                              |
| `autocomplete` | `(autocomplete: AutocompleteInteraction) => Promise<void>`             | No       | Handler for autocomplete suggestions                                                          |

**File:** `src/shared/discord/slash-command.ts`

## Subcommand

Interface for subcommands within a parent slash command.

```typescript
interface Subcommand {
  data: SlashCommandSubcommandBuilder | ((subcommandGroup: SlashCommandSubcommandBuilder) => SlashCommandSubcommandBuilder);
  execute: SlashCommandHandler;
  autocomplete?: AutocompleteHandler;
}
```

| Property       | Type                                                          | Required | Description                            |
| -------------- | ------------------------------------------------------------- | -------- | -------------------------------------- |
| `data`         | `SlashCommandSubcommandBuilder \| (builder) => builder`       | Yes      | Subcommand builder or builder function |
| `execute`      | `(interaction: ChatInputCommandInteraction) => Promise<void>` | Yes      | Async handler for the subcommand       |
| `autocomplete` | `(autocomplete: AutocompleteInteraction) => Promise<void>`    | No       | Handler for autocomplete suggestions   |

**File:** `src/shared/discord/slash-command.ts`

## ContextMenuCommand

Interface for right-click context menu commands on messages or users.

```typescript
interface ContextMenuCommand {
  data: ContextMenuCommandBuilder;
  execute: ContextMenuCommandInteractionHandler;
}
```

| Property  | Type                                                            | Required | Description                                                                   |
| --------- | --------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------- |
| `data`    | `ContextMenuCommandBuilder`                                     | Yes      | [discord.js](https://discord.js.org/) builder defining the context menu entry |
| `execute` | `(interaction: ContextMenuCommandInteraction) => Promise<void>` | Yes      | Async handler for the context menu action                                     |

**File:** `src/shared/discord/context-menu-command.ts`

## Type Aliases

```typescript
type SlashCommandHandler = (interaction: ChatInputCommandInteraction) => Promise<void>;
type AutocompleteHandler = (autocomplete: AutocompleteInteraction) => Promise<void>;
type ContextMenuCommandInteractionHandler = (interaction: ContextMenuCommandInteraction) => Promise<void>;
```

## Registration

Commands are registered in `src/commands.ts`, which default-imports each `<slice>/command` and exports both lists:

- **Slash commands:** `slashCommands: SlashCommand[]`
- **Context menu commands:** `contextMenuCommands: ContextMenuCommand[]`

`bin/main.ts` injects both arrays into the interaction processor for dispatch and uses them for global deployment in production, and `pnpm run deploy:command` uses them to register guild commands with the [Discord API](https://discord.com/developers/docs/interactions/application-commands).

## Handler Convention

Top-level commands and subcommand modules use different shapes.

### Top-level command (`command.ts`)

Export the handler by name (`export const execute: SlashCommandHandler`, or a named handler such as `ask8Ball` for leaf commands), then default-export the `SlashCommand`. Tests import the named handler and call it directly, not `command.execute(interaction)`.

```typescript
export const execute: SlashCommandHandler = async (interaction) => {
  await interaction.reply('pong');
};

const command: SlashCommand = { data, execute };
export default command;
```

### Subcommand module (one file per subcommand)

Export the handler by name and default-export the `Subcommand`. The router `command.ts` imports the default object and dispatches by name. Subcommand tests import `{ execute }`.

```typescript
export const execute: SlashCommandHandler = async (interaction) => {
  await interaction.reply('pong');
};

const command: Subcommand = { data, execute };
export default command;
```
