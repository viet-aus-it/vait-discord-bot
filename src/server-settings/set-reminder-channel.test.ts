import { MessageFlags } from 'discord.js';
import { describe, expect, vi } from 'vitest';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import * as repository from './repository';
import { execute } from './set-reminder-channel';

describe('server-settings reminder-channel', () => {
  chatInputCommandInteractionTest('Should reply with error if it cannot set the channel', async ({ interaction, channel }) => {
    vi.spyOn(repository, 'setReminderChannel').mockRejectedValueOnce(new Error('Synthetic Error'));
    interaction.options.getChannel.mockReturnValueOnce(channel);

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith({
      content: 'Cannot save this reminder channel for this server. Please try again.',
      flags: MessageFlags.Ephemeral,
    });
  });

  chatInputCommandInteractionTest('Should be able to set channel and reply', async ({ interaction, channel }) => {
    interaction.options.getChannel.mockReturnValueOnce(channel);

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith(`Successfully saved setting. Reminders will be broadcasted in <#${channel.id}>`);
  });
});
