import { ChannelType, MessageFlags } from 'discord.js';
import type { FetchMemberOptions, GuildBasedChannel, GuildMember, ButtonInteraction, Message } from 'discord.js';
import { afterEach, describe, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { setBirthdayChannel, setBirthdayProcessedDate } from '../../server-settings/repository';
import { sydney } from '../../shared/lib/date';
import { getBirthday, saveBirthday } from '../repository';
import { execute } from './run';

describe('birthday-admin run', () => {
  afterEach(() => vi.useRealTimers());
  chatInputCommandInteractionTest('handles run and dismisses its result', async ({ interaction }) => {
    interaction.options.getBoolean.mockReturnValue(false);
    interaction.editReply.mockImplementationOnce(async () => {
      vi.useFakeTimers();
      return mockDeep<Message>();
    });
    await execute(interaction);
    expect(interaction.editReply).toHaveBeenCalledWith('Birthday announcements are disabled.');
    expect(JSON.stringify(interaction.editReply.mock.calls)).not.toContain('1987');
    await vi.advanceTimersByTimeAsync(15000 - 1);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
  });

  chatInputCommandInteractionTest('cancels forced resend', async ({ interaction }) => {
    await saveBirthday(interaction.guildId!, 'birthday-target', { day: 1, month: 1, birthYear: 1987, showAge: false });
    interaction.id = 'confirmation';
    const member = mockDeep<GuildMember>();
    member.permissions.has.mockReturnValue(true);
    vi.mocked<(options: FetchMemberOptions) => Promise<GuildMember>>(interaction.guild!.members.fetch).mockResolvedValue(member);
    const button = mockDeep<ButtonInteraction>();
    Object.assign(button, { guild: interaction.guild });
    const message = mockDeep<Message>();
    interaction.editReply.mockResolvedValueOnce(message);
    interaction.options.getBoolean.mockReturnValue(true);
    button.customId = 'birthday-no:confirmation';
    button.memberPermissions?.has.mockReturnValue(true);
    message.awaitMessageComponent.mockResolvedValue(button);
    vi.useFakeTimers();
    await execute(interaction);
    expect(await getBirthday(interaction.guildId!, 'birthday-target')).toBeDefined();
    expect(message.awaitMessageComponent).toHaveBeenCalledWith(expect.objectContaining({ time: 60_000 }));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    expect(button.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    expect(button.editReply).toHaveBeenCalledWith('Cancelled.');
    expect(button.deleteReply).not.toHaveBeenCalled();
  });

  chatInputCommandInteractionTest('processes an already recorded date after force is confirmed', async ({ interaction, channel }) => {
    const guild = interaction.guild!;
    channel.id = 'birthday-channel';
    Object.assign(channel, { type: ChannelType.GuildText });
    vi.mocked<(id: string) => Promise<GuildBasedChannel | null>>(guild.channels.fetch).mockResolvedValue(channel);
    const member = mockDeep<GuildMember>();
    member.permissions.has.mockReturnValue(true);
    Object.assign(guild.members, { me: member });
    vi.mocked<(options: FetchMemberOptions) => Promise<GuildMember>>(guild.members.fetch).mockResolvedValue(member);
    channel.permissionsFor.mockReturnValue(member.permissions);
    await setBirthdayChannel(guild.id, channel.id);
    await setBirthdayProcessedDate(guild.id, sydney(new Date()).date);
    interaction.id = 'confirmation';
    interaction.options.getBoolean.mockReturnValue(true);
    const button = mockDeep<ButtonInteraction>();
    Object.assign(button, { guild });
    button.customId = 'birthday-yes:confirmation';
    button.memberPermissions?.has.mockReturnValue(true);
    const message = mockDeep<Message>();
    message.awaitMessageComponent.mockResolvedValue(button);
    interaction.editReply.mockResolvedValueOnce(message);

    await execute(interaction);

    expect(button.editReply).toHaveBeenCalledWith('No eligible birthdays today.');
  });
});
