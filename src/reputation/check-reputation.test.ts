import { MessageFlags } from 'discord.js';
import { describe, expect, vi } from 'vitest';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import { seedUser } from '../../test/fixtures/db-seed';
import { getDbClient } from '../shared/db';
import { execute } from './check-reputation';
import * as utils from './utils';

describe('rep check', () => {
  chatInputCommandInteractionTest('should send reply with user rep', async ({ interaction }) => {
    await seedUser('1', 4);
    interaction.member!.user.id = '1';

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith('<@1>: 4 Rep');
  });

  chatInputCommandInteractionTest('should reply with 0 rep without writing a row for an unknown user', async ({ interaction }) => {
    interaction.member!.user.id = '1';

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledWith('<@1>: 0 Rep');
    expect(await getDbClient().query.user.findFirst({ where: { id: '1' } })).toBeUndefined();
  });

  chatInputCommandInteractionTest('should reply ephemerally if the user lookup fails', async ({ interaction }) => {
    vi.spyOn(utils, 'getUserReputation').mockRejectedValueOnce(new Error('db down'));

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith({ content: 'Cannot check reputation. Please try again later.', flags: MessageFlags.Ephemeral });
  });
});
