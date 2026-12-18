import { MessageFlags } from 'discord.js';
import { afterEach, beforeEach, describe, expect, vi } from 'vitest';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import { execute } from './me';
import { saveBirthday } from './repository';

describe('birthday me', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  chatInputCommandInteractionTest('handles birthday me privately', async ({ interaction }) => {
    interaction.user.id = 'birthday-member';
    await saveBirthday(interaction.guildId!, interaction.user.id, { day: 29, month: 2, birthYear: 2000, showAge: false });
    await execute(interaction);
    expect(interaction.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    expect(interaction.editReply).toHaveBeenCalledWith('29 February 2000. Display age: No.');
    await vi.advanceTimersByTimeAsync(30000 - 1);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
  });
});
