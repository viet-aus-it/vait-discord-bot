# Build Your First Slash Command

Create a `/ping` command from scratch, register it, deploy it, and write a test for it.

## Prerequisites

- Completed the [Quick Start](../../how-to/01-quick-start.md) setup
- Bot running locally with `pnpm run start`

## Step 1: Create the Feature Directory

Create a new feature folder for your command:

```
src/ping/
```

## Step 2: Write the Command

Create `src/ping/command.ts`:

```typescript
import { InteractionContextType, SlashCommandBuilder } from 'discord.js';

import type { SlashCommand, SlashCommandHandler } from '../shared/discord/slash-command';

const data = new SlashCommandBuilder().setName('ping').setDescription('Check if the bot is alive').setContexts(InteractionContextType.Guild);

export const ping: SlashCommandHandler = async (interaction) => {
  await interaction.reply('Pong!');
};

const command: SlashCommand = {
  data,
  execute: ping,
};

export default command;
```

The handler is a named export so tests can import and call it directly, while the default export stays the `SlashCommand` that the registry in `src/commands.ts` uses. For details on the `SlashCommand` interface and builder types, see [Command Interfaces](../../reference/06-command-interfaces.md).

## Step 3: Register the Command

Open `src/commands.ts` and add your command:

```typescript
import ping from './ping/command';

export const slashCommands: SlashCommand[] = [
  // ... existing commands
  ping,
];
```

## Step 4: Add an Option

Update the command to accept an optional message:

```typescript
const data = new SlashCommandBuilder()
  .setName('ping')
  .setDescription('Check if the bot is alive')
  .addStringOption((option) => option.setName('message').setDescription('Optional message to echo back').setRequired(false))
  .setContexts(InteractionContextType.Guild);

export const ping: SlashCommandHandler = async (interaction) => {
  const message = interaction.options.getString('message');
  const reply = message ? `Pong! You said: ${message}` : 'Pong!';
  await interaction.reply(reply);
};
```

See the [discord.js builder docs](https://discord.js.org/docs/packages/builders/main) for all available option types.

## Step 5: Deploy and Test

Deploy the command to your test server:

```bash
pnpm run deploy:command
```

Open Discord and type `/ping`. You should see your command in the autocomplete. Run it and the bot replies with "Pong!".

Try `/ping message: hello`, you should see "Pong! You said: hello".

## Step 6: Write a Test

Create `src/ping/command.test.ts`:

```typescript
import { describe, expect } from 'vitest';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import { ping } from './command';

describe('ping', () => {
  chatInputCommandInteractionTest('should reply with Pong!', async ({ interaction }) => {
    await ping(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith('Pong!');
  });

  chatInputCommandInteractionTest('should echo the message if provided', async ({ interaction }) => {
    interaction.options.getString.mockReturnValueOnce('hello');

    await ping(interaction);

    expect(interaction.reply).toHaveBeenCalledWith('Pong! You said: hello');
  });
});
```

Run the test:

```bash
pnpm test src/ping/command.test.ts
```

You should see both tests pass.

## Step 7: Record Span Errors

Record errors on the active OTel span using `recordSpanError` so they appear in traces. This is a no-op when OTel is disabled, so it has no impact on regular operation.

```typescript
import { MessageFlags } from 'discord.js';
import { Result } from 'oxide.ts';

import { recordSpanError } from '../shared/telemetry/tracer';

// fetchSomething is a placeholder for any async call that can fail
export const ping: SlashCommandHandler = async (interaction) => {
  const op = await Result.safe(fetchSomething());
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-ping-fetch-failed');
    await interaction.reply({ content: 'Something went wrong.', flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.reply('Pong!');
};
```

Error spans set the span status to `Error` and carry an `error.type` slug. Conditions the handler recovers from (e.g. user input that blocks the operation) are handled, so per the OTel [recording errors](https://opentelemetry.io/docs/specs/semconv/general/recording-errors/) guideline they are logged at `warn`/`info` and do NOT create error spans. See [Span Error Recording](../../reference/08-error-handling.md#span-error-recording).

See [Why OpenTelemetry](../../explanation/01-architecture.md#why-opentelemetry) for the wide events pattern.

## What's Next

- [Add a Database-Backed Feature](./02-database-backed-feature.md)
- [Test Your Command](./03-testing-your-command.md)
