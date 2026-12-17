# Restrict a Command to Admins

Build a slash command that only members with a given Discord permission can see and use, then add a runtime check for rules that default permissions cannot express.

## Prerequisites

- Completed [Build Your First Slash Command](./01-your-first-slash-command.md)
- Bot running locally with `pnpm run start`
- A role with Manage Channels (or Administrator) on your test Discord server

## Step 1: Create the Command with Default Permissions

Create `src/slash-commands/announce/index.ts`:

```typescript
import { InteractionContextType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';

import type { SlashCommand, SlashCommandHandler } from '../builder';

const data = new SlashCommandBuilder()
  .setName('announce')
  .setDescription('Send an announcement to the channel')
  .addStringOption((option) => option.setName('message').setDescription('Announcement text').setRequired(true))
  .setContexts(InteractionContextType.Guild)
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels);

export const announce: SlashCommandHandler = async (interaction) => {
  const message = interaction.options.getString('message', true);
  await interaction.reply(message);
};

const command: SlashCommand = {
  data,
  execute: announce,
};

export default command;
```

`.setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)` is the primary gate. Discord hides the command from members who lack the permission and blocks them from invoking it, so the handler needs no runtime check for this case. `server-settings` and `autobump-threads` work this way.

Just flagging one caveat: server admins can override per-command permissions in Server Settings, Integrations, so default permissions are a sensible default and not a hard guarantee. See [Command Interfaces](../../reference/06-command-interfaces.md) for the full `SlashCommand` API.

## Step 2: Add a Runtime Check When Defaults Are Not Enough

Add a runtime check only for rules that default permissions cannot express, or for destructive flows where you want a second line of defence. The project provides two helpers in `src/utils/permission.ts`, and both accept `GuildMember | null`:

```typescript
import { isAdmin, isModerator } from '../../utils/permission';

// Administrator permission
isAdmin(interaction.inCachedGuild() ? interaction.member : null);

// A role named "moderator", which default permissions cannot express
isModerator(interaction.inCachedGuild() ? interaction.member : null);
```

Examples in the codebase:

- `/rep set` (`src/slash-commands/reputation/set-reputation.ts`) allows `isAdmin || isModerator`, because a role named "moderator" is not a Discord permission
- `/birthday-admin` (`src/slash-commands/birthday-admin/index.ts`) pairs `setDefaultMemberPermissions(Administrator)` with a runtime `isAdmin` check because its flows are destructive

A runtime-checked handler looks like this:

```typescript
export const announce: SlashCommandHandler = async (interaction) => {
  const member = interaction.inCachedGuild() ? interaction.member : null;
  if (!isAdmin(member) && !isModerator(member)) {
    await interaction.reply({ content: 'You do not have permission to use this command.', flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.reply(interaction.options.getString('message', true));
};
```

This needs `MessageFlags` imported from `discord.js` and the helpers imported from `'../../utils/permission'`. If you keep the `ManageChannels` default permission alongside it, remember that a moderator without Manage Channels will never see the command, so align the two or drop the default permission for this variant.

## Step 3: Register and Deploy

Add to `src/slash-commands/index.ts`:

```typescript
import announce from './announce';

export const commands: SlashCommand[] = [
  // ... existing commands
  announce,
];
```

```bash
pnpm run deploy:command
```

## Step 4: Test It

Open Discord with a role that has Manage Channels and type `/announce`. You should see the command in autocomplete. Run it and the bot posts your message.

Switch to an account without that permission (or remove the role temporarily). Type `/announce`. You should not see the command in the autocomplete list.

## Step 5: Write a Test

Default permissions are enforced by Discord, so a unit test can only assert that the command declares them. Create `src/slash-commands/announce/index.test.ts`:

```typescript
import { PermissionFlagsBits } from 'discord.js';
import { describe, expect } from 'vitest';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import command, { announce } from './index';

describe('announce', () => {
  chatInputCommandInteractionTest('should declare ManageChannels as the default permission', () => {
    expect(command.data.toJSON().default_member_permissions).toBe(PermissionFlagsBits.ManageChannels.toString());
  });

  chatInputCommandInteractionTest('should post the message', async ({ interaction }) => {
    interaction.options.getString.mockReturnValueOnce('Hello everyone');

    await announce(interaction);

    expect(interaction.reply).toHaveBeenCalledWith('Hello everyone');
  });
});
```

If you added the runtime check from Step 2, test the denial path by mutating fields on the shared fixture's member, the way `src/slash-commands/birthday-admin/index.test.ts` does. Do not use `Object.defineProperty` on the fixture, it is a module-level singleton and the override can leak between tests:

```typescript
import type { GuildMember } from 'discord.js';
import { mockDeep } from 'vitest-mock-extended';

chatInputCommandInteractionTest('should reject members without permission', async ({ interaction }) => {
  const member = mockDeep<GuildMember>();
  member.permissions.has.mockReturnValue(false);
  member.roles.cache.some.mockReturnValue(false);
  interaction.member = member;
  interaction.inCachedGuild.mockReturnValue(true);

  await announce(interaction);

  expect(interaction.reply).toHaveBeenCalledWith(expect.objectContaining({ content: 'You do not have permission to use this command.' }));
});
```

Run:

```bash
pnpm test src/slash-commands/announce/
```

You should see the test pass.

## What's Next

- `server-settings` and `autobump-threads` are production examples of the default-permissions-only pattern, `/rep set` and `/birthday-admin` show runtime checks
- [Bot Commands Reference](../../reference/01-commands-list.md) for all admin commands
