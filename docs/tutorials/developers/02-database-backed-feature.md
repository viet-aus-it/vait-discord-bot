# Add a Database-Backed Feature

Build a `/kudos` command with two subcommands that reads from and writes to [PostgreSQL](https://www.postgresql.org/) using [Drizzle](https://orm.drizzle.team/).

The finished command has:

- `/kudos give @user`, give kudos to someone (writes to DB)
- `/kudos check @user`, check someone's kudos count (reads from DB)

## Prerequisites

- Completed [Build Your First Slash Command](./01-your-first-slash-command.md)
- [Docker](https://www.docker.com/) running (for the local database)
- Bot running with `pnpm run start`

## Step 1: Update the Schema

For this tutorial, reuse the existing `User` model and its `reputation` field. If your feature needs a new table, add it to `src/shared/db/schema/schema.ts` and run:

```bash
pnpm drizzle:generate
pnpm drizzle:migrate
```

See [Database Schema](../../reference/04-database-schema.md) for the full model reference.

## Step 2: Create Utility Functions

The `give` subcommand needs the user rows to exist before it writes to them. The shared helpers live in `src/member/utils.ts`, and features may import another feature's files directly, so import them from there rather than copying them. `ensureUsers(ids)` guarantees the foreign key resolves:

```typescript
import { ensureUsers } from '../member/utils';
```

Queries the feature owns go in `src/kudos/utils.ts`. Commands and jobs call these functions and never call `getDbClient()` themselves, which keeps database access in one file per feature.

Create `src/kudos/utils.ts`:

```typescript
import { eq, sql } from 'drizzle-orm';

import { getDbClient } from '../shared/db';
import { user } from '../shared/db/schema/schema';

export const giveKudos = async (userId: string) => {
  const db = getDbClient();

  const [updated] = await db
    .update(user)
    .set({ reputation: sql`${user.reputation} + 1` })
    .where(eq(user.id, userId))
    .returning();

  return updated;
};

export const getKudos = async (userId: string) => {
  return getDbClient().query.user.findFirst({ where: { id: userId } });
};
```

## Step 3: Create the Check Subcommand

Create `src/kudos/check.ts`:

```typescript
import { SlashCommandSubcommandBuilder } from 'discord.js';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { getKudos } from './utils';

const data = new SlashCommandSubcommandBuilder()
  .setName('check')
  .setDescription('Check kudos for a user')
  .addUserOption((option) => option.setName('user').setDescription('User to check').setRequired(false));

export const execute: SlashCommandHandler = async (interaction) => {
  const targetUser = interaction.options.getUser('user') ?? interaction.user;
  const user = await getKudos(targetUser.id);

  // No row means zero reputation, so a read-only command never needs to create one.
  await interaction.reply(`${targetUser.displayName} has ${user?.reputation ?? 0} kudos.`);
};

const command: Subcommand = { data, execute };
export default command;
```

## Step 4: Create the Give Subcommand

Create `src/kudos/give.ts`:

```typescript
import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { ensureUsers } from '../member/utils';
import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { giveKudos } from './utils';

const data = new SlashCommandSubcommandBuilder()
  .setName('give')
  .setDescription('Give kudos to someone')
  .addUserOption((option) => option.setName('user').setDescription('User to give kudos to').setRequired(true));

export const execute: SlashCommandHandler = async (interaction) => {
  const targetUser = interaction.options.getUser('user', true);

  if (targetUser.id === interaction.user.id) {
    await interaction.reply({ content: "You can't give kudos to yourself!", flags: MessageFlags.Ephemeral });
    return;
  }

  await ensureUsers([interaction.user.id, targetUser.id]);

  const result = await Result.safe(giveKudos(targetUser.id));
  if (result.isErr()) {
    await interaction.reply({ content: 'Could not give kudos, please try again.', flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.reply(`Gave kudos to ${targetUser.displayName}! They now have ${result.unwrap().reputation}.`);
};

const command: Subcommand = { data, execute };
export default command;
```

## Step 5: Create the Parent Command

Create `src/kudos/command.ts`:

```typescript
import { InteractionContextType, SlashCommandBuilder } from 'discord.js';

import type { SlashCommand, SlashCommandHandler } from '../shared/discord/slash-command';
import check from './check';
import give from './give';

const data = new SlashCommandBuilder()
  .setName('kudos')
  .setDescription('Kudos module')
  .setContexts(InteractionContextType.Guild)
  .addSubcommand(check.data)
  .addSubcommand(give.data);

const subcommands = [check, give];

export const execute: SlashCommandHandler = async (interaction) => {
  const requested = interaction.options.getSubcommand(true);
  const subcommand = subcommands.find((cmd) => cmd.data.name === requested);
  return subcommand?.execute(interaction);
};

const command: SlashCommand = {
  data,
  execute,
};

export default command;
```

Subcommand files export `execute` by name (so their tests can import it) and default-export the `Subcommand`; the parent `command.ts` also exports its `execute` by name (for its own test) and default-exports the `SlashCommand`. For details on the `Subcommand` interface and routing pattern, see [Command Interfaces](../../reference/06-command-interfaces.md).

## Step 6: Register and Deploy

Add to `src/commands.ts`:

```typescript
import kudos from './kudos/command';

export const slashCommands: SlashCommand[] = [
  // ... existing commands
  kudos,
];
```

Deploy:

```bash
pnpm run deploy:command
```

Open Discord and run `/kudos check`. You should see "YourName has 0 kudos."

Run `/kudos give @someone`. You should see "Gave kudos to someone! They now have 1."

## Step 7: Write a Test

Create `src/kudos/check.test.ts`:

```typescript
import type { User } from 'discord.js';
import { describe, expect } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import { seedUser } from '../../test/fixtures/db-seed';
import { execute } from './check';

describe('kudos check', () => {
  chatInputCommandInteractionTest('should show reputation for a seeded user', async ({ interaction }) => {
    await seedUser('123', 5);

    const mockUser = mockDeep<User>();
    mockUser.id = '123';
    // displayName is a readonly getter on User, so it is assigned at runtime rather than typed as a literal
    Object.assign(mockUser, { displayName: 'TestUser' });
    interaction.options.getUser.mockReturnValueOnce(mockUser);

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledWith('TestUser has 5 kudos.');
  });
});
```

Run:

```bash
pnpm test src/kudos/
```

You should see the test pass.

## What's Next

- [Test Your Command](./03-testing-your-command.md)
- The `reputation` command (`src/reputation/`) is the production version of this pattern with 5 subcommands and admin permission checks
