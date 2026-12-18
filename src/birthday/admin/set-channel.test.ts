import { ChannelType, PermissionsBitField } from 'discord.js';
import type { GuildBasedChannel, GuildMember, TextChannel } from 'discord.js';
import { afterEach, beforeEach, describe, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { getBirthdayChannel } from '../../server-settings/repository';
import { execute } from './set-channel';

describe('birthday-admin set-channel', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  chatInputCommandInteractionTest('handles set-channel and dismisses its result', async ({ interaction }) => {
    const channel = mockDeep<TextChannel>();
    channel.id = 'birthday-channel';
    channel.guildId = interaction.guildId!;
    channel.type = ChannelType.GuildText;
    channel.permissionsFor.mockReturnValue(new PermissionsBitField(PermissionsBitField.Flags.Administrator));
    Object.assign(interaction.guild!.members, { me: mockDeep<GuildMember>() });
    vi.mocked<(id: string) => Promise<GuildBasedChannel | null>>(interaction.guild!.channels.fetch).mockResolvedValue(channel);
    interaction.options.getChannel.mockReturnValue(channel);
    await execute(interaction);
    expect(await getBirthdayChannel(interaction.guildId!)).toBe(channel.id);
    expect(JSON.stringify(interaction.editReply.mock.calls)).not.toContain('1987');
    await vi.advanceTimersByTimeAsync(5000 - 1);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
  });
});
