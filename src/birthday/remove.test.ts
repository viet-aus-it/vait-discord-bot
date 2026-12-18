import { MessageFlags } from 'discord.js';
import { afterEach, beforeEach, describe, expect, vi } from 'vitest';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import { execute } from './remove';
import { saveBirthday, getBirthday } from './repository';

describe('birthday remove', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  chatInputCommandInteractionTest('handles birthday remove privately', async ({ interaction }) => {
    interaction.user.id = 'birthday-member';
    await saveBirthday(interaction.guildId!, interaction.user.id, { day: 29, month: 2, birthYear: 2000, showAge: false });
    await execute(interaction);
    expect(interaction.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    expect(await getBirthday(interaction.guildId!, interaction.user.id)).toBeUndefined();
    await vi.advanceTimersByTimeAsync(5000 - 1);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
  });
});
