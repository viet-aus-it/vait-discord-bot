# Deploy Commands

Deploy slash commands and context menu commands to a test Discord server.

## Prerequisites

Ensure your `.env` file has `GUILD_ID`, `TOKEN`, and `CLIENT_ID` filled in.

## Register Your Commands

Create your command as `src/your-command/command.ts`, then add it to `src/commands.ts`:

```ts
// src/commands.ts
import yourCommand from './your-command/command';

export const slashCommands: SlashCommand[] = [
  // ... existing commands
  yourCommand,
];
```

Context menu commands go in `contextMenuCommands` in the same file.

Then run:

```bash
pnpm run deploy:command
```

Run this command only once per registration change.

## Fix "Error: Cannot deploy commands"

Authorise the bot with the `bot` and `applications.commands` scopes:

```
https://discord.com/api/oauth2/authorize?client_id=$CLIENT_ID&permissions=0&scope=bot%20applications.commands
```

Replace `$CLIENT_ID` with your actual client ID.

## Fix Authentication Failure

Open your `.env` file and verify `TOKEN` and `CLIENT_ID`. In development, `GUILD_ID` must also be set for command deployment.

## Fix "Bot Cannot Read Message Content"

In the [Discord Developer Portal](https://discord.com/developers/applications), go to **Bot > Privileged Gateway Intents** and enable **Message Content Intent** and **Server Members Intent**. The Server Members Intent lets `/rep give-thread` retrieve thread members.
