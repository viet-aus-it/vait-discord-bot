import { faker } from '@faker-js/faker';
import { MessageFlags } from 'discord.js';
import { describe, expect, vi } from 'vitest';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import * as repository from './repository';
import { execute } from './set-aoc-settings';

const mockKey = faker.string.alphanumeric({ length: 127 });
const mockLeaderboardId = faker.string.alphanumeric();

describe('server-settings set-advent-of-code-key', () => {
  chatInputCommandInteractionTest('should reply with error if it cannot set the key', async ({ interaction }) => {
    vi.spyOn(repository, 'setAocSettings').mockRejectedValueOnce(new Error('Synthetic Error save aoc settings'));
    interaction.options.getString.mockImplementation((name) => {
      switch (name) {
        case 'key': {
          return mockKey;
        }

        case 'leaderboard-id': {
          return mockLeaderboardId;
        }

        default:
          return '';
      }
    });

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith({
      content: 'Cannot set this AOC key. Please try again. Error: Error: Synthetic Error save aoc settings',
      flags: MessageFlags.Ephemeral,
    });
  });

  chatInputCommandInteractionTest('Should be able to set AOC key and reply', async ({ interaction }) => {
    interaction.options.getString.mockImplementation((name) => {
      switch (name) {
        case 'key': {
          return mockKey;
        }

        case 'leaderboard-id': {
          return mockLeaderboardId;
        }

        default:
          return '';
      }
    });

    await execute(interaction);

    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith('Successfully saved setting. You can now get AOC Leaderboard.');
  });
});
