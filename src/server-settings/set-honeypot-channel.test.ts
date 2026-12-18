import { MessageFlags } from 'discord.js';
import { afterEach, describe, expect, vi } from 'vitest';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import { setHoneypotChannelId } from '../moderation/honeypot';
import * as repository from './repository';
import { execute } from './set-honeypot-channel';

vi.mock('../moderation/honeypot');
const mockSetHoneypotChannelId = vi.mocked(setHoneypotChannelId);

describe('server-settings honeypot-channel', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Set honeypot channel', () => {
    chatInputCommandInteractionTest('Should be able to set channel and reply', async ({ interaction, channel }) => {
      interaction.options.getChannel.mockReturnValueOnce(channel);

      await execute(interaction);

      expect(mockSetHoneypotChannelId).toHaveBeenCalledWith(interaction.guildId, channel.id);
      expect(interaction.reply).toHaveBeenCalledOnce();
      expect(interaction.reply).toHaveBeenCalledWith(`Successfully saved setting. Honeypot channel set to <#${channel.id}>`);
    });

    chatInputCommandInteractionTest('Should reply with error if it cannot set the channel', async ({ interaction, channel }) => {
      vi.spyOn(repository, 'setHoneypotChannel').mockRejectedValueOnce(new Error('Synthetic Error'));
      interaction.options.getChannel.mockReturnValueOnce(channel);

      await execute(interaction);

      expect(mockSetHoneypotChannelId).not.toHaveBeenCalled();
      expect(interaction.reply).toHaveBeenCalledOnce();
      expect(interaction.reply).toHaveBeenCalledWith({
        content: 'Cannot save this honeypot channel for this server. Please try again.',
        flags: MessageFlags.Ephemeral,
      });
    });
  });
});
