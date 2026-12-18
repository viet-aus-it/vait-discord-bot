import { afterEach, beforeEach, describe, expect, vi } from 'vitest';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { setBirthdayChannel, getBirthdayChannel } from '../../server-settings/repository';
import { execute } from './clear-channel';

describe('birthday-admin clear-channel', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  chatInputCommandInteractionTest('handles clear-channel and dismisses its result', async ({ interaction }) => {
    await setBirthdayChannel(interaction.guildId!, 'previous-channel');
    await execute(interaction);
    expect(await getBirthdayChannel(interaction.guildId!)).toBeNull();
    expect(JSON.stringify(interaction.editReply.mock.calls)).not.toContain('1987');
    await vi.advanceTimersByTimeAsync(5000 - 1);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
  });
});
