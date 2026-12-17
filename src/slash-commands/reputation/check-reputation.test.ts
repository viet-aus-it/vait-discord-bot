import { MessageFlags } from 'discord.js';
import { describe, expect, vi } from 'vitest';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { execute } from './check-reputation';
import * as utils from './utils';

describe('checkReputation', () => {
  chatInputCommandInteractionTest('should send reply with user rep', async ({ interaction }) => {
    interaction.member!.user.id = '1';

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith('<@1>: 0 Rep');
  });

  chatInputCommandInteractionTest('should reply ephemerally if the user lookup fails', async ({ interaction }) => {
    vi.spyOn(utils, 'getOrCreateUser').mockRejectedValueOnce(new Error('db down'));

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith({ content: 'Cannot check reputation. Please try again later.', flags: MessageFlags.Ephemeral });
  });
});
