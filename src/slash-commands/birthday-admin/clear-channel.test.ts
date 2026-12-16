import { afterEach, beforeEach, expect, vi } from 'vitest';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { saveSettings, settingsFor } from '../birthday/utils';
import { execute } from './clear-channel';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
chatInputCommandInteractionTest('handles clear-channel and dismisses its result', async ({ interaction }) => {
  await saveSettings(interaction.guildId!, { birthdayChannel: 'previous-channel' });
  await execute(interaction);
  expect((await settingsFor(interaction.guildId!))?.birthdayChannel).toBeNull();
  expect(JSON.stringify(interaction.editReply.mock.calls)).not.toContain('1987');
  await vi.advanceTimersByTimeAsync(5000 - 1);
  expect(interaction.deleteReply).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
});
