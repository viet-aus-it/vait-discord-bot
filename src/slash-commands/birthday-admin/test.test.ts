import { ChannelType, PermissionsBitField, type GuildBasedChannel, type GuildMember, type TextChannel } from 'discord.js';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { setBirthdayChannel, getBirthdayAnnouncementSettings } from '../server-settings/utils';
import { execute } from './test';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
chatInputCommandInteractionTest('handles test and dismisses its result', async ({ interaction }) => {
  const channel = mockDeep<TextChannel>();
  channel.id = 'birthday-channel';
  channel.guildId = interaction.guildId!;
  channel.type = ChannelType.GuildText;
  channel.permissionsFor.mockReturnValue(new PermissionsBitField(PermissionsBitField.Flags.Administrator));
  Object.assign(interaction.guild!.members, { me: mockDeep<GuildMember>() });
  vi.mocked<(id: string) => Promise<GuildBasedChannel | null>>(interaction.guild!.channels.fetch).mockResolvedValue(channel);
  await setBirthdayChannel(interaction.guildId!, channel.id);
  await execute(interaction);
  expect(interaction.editReply).toHaveBeenCalledWith(expect.objectContaining({ allowedMentions: { parse: [], users: [] } }));
  expect(channel.send).not.toHaveBeenCalled();
  expect((await getBirthdayAnnouncementSettings(interaction.guildId!))?.birthdayProcessedDate).toBeNull();
  expect(JSON.stringify(interaction.editReply.mock.calls)).not.toContain('1987');
  await vi.advanceTimersByTimeAsync(60000 - 1);
  expect(interaction.deleteReply).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
});
