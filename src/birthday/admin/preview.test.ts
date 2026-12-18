import { ChannelType, MessageFlags, PermissionsBitField } from 'discord.js';
import type { GuildBasedChannel, GuildMember, TextChannel } from 'discord.js';
import { afterEach, beforeEach, describe, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { getBirthdayAnnouncementSettings, setBirthdayChannel, setBirthdayProcessedDate } from '../../server-settings/repository';
import { execute } from './command';

describe('birthday-admin preview', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  chatInputCommandInteractionTest('previews privately without publishing or changing the processed date and dismisses the reply', async ({ interaction }) => {
    const channel = mockDeep<TextChannel>();
    const member = mockDeep<GuildMember>();
    const processedDate = '2026-07-09';
    member.permissions.has.mockReturnValue(true);
    interaction.member = member;
    interaction.inCachedGuild.mockReturnValue(true);
    interaction.options.getSubcommand.mockReturnValue('preview');
    channel.id = 'birthday-channel';
    channel.guildId = interaction.guildId!;
    channel.type = ChannelType.GuildText;
    channel.permissionsFor.mockReturnValue(new PermissionsBitField(PermissionsBitField.Flags.Administrator));
    Object.assign(interaction.guild!.members, { me: member });
    vi.mocked<(id: string) => Promise<GuildBasedChannel | null>>(interaction.guild!.channels.fetch).mockResolvedValue(channel);
    await setBirthdayChannel(interaction.guildId!, channel.id);
    await setBirthdayProcessedDate(interaction.guildId!, processedDate);
    await execute(interaction);
    expect(interaction.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    expect(interaction.editReply).toHaveBeenCalledWith(expect.objectContaining({ allowedMentions: { parse: [], users: [] } }));
    expect(channel.send).not.toHaveBeenCalled();
    expect((await getBirthdayAnnouncementSettings(interaction.guildId!))?.birthdayProcessedDate).toBe(processedDate);
    expect(JSON.stringify(interaction.editReply.mock.calls)).not.toContain('1987');
    await vi.advanceTimersByTimeAsync(60000 - 1);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
  });
});
