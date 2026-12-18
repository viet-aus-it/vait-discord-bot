import { MessageFlags } from 'discord.js';
import type { FetchMemberOptions, GuildMember, ButtonInteraction, Message } from 'discord.js';
import { afterEach, beforeEach, describe, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { getBirthday, saveBirthday } from '../birthday/utils';
import { execute } from './remove-all';

describe('birthday-admin remove-all', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  chatInputCommandInteractionTest('handles remove-all and dismisses its result', async ({ interaction }) => {
    await saveBirthday(interaction.guildId!, 'birthday-target', { day: 1, month: 1, birthYear: 1987, showAge: false });
    interaction.id = 'confirmation';
    const member = mockDeep<GuildMember>();
    member.permissions.has.mockReturnValue(true);
    vi.mocked<(options: FetchMemberOptions) => Promise<GuildMember>>(interaction.guild!.members.fetch).mockResolvedValue(member);
    const button = mockDeep<ButtonInteraction>();
    Object.assign(button, { guild: interaction.guild });
    const message = mockDeep<Message>();
    interaction.editReply.mockResolvedValueOnce(message);
    button.customId = 'birthday-yes:confirmation';
    button.memberPermissions?.has.mockReturnValue(true);
    message.awaitMessageComponent.mockResolvedValue(button);
    await execute(interaction);
    expect(button.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    expect(button.editReply).toHaveBeenCalledWith('Removed 1 birthday registration(s).');
    expect(await getBirthday(interaction.guildId!, 'birthday-target')).toBeUndefined();
    expect(JSON.stringify(interaction.editReply.mock.calls)).not.toContain('1987');
    await vi.advanceTimersByTimeAsync(5000 - 1);
    expect(button.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(button.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
  });

  chatInputCommandInteractionTest('cancels bulk removal', async ({ interaction }) => {
    await saveBirthday(interaction.guildId!, 'birthday-target', { day: 1, month: 1, birthYear: 1987, showAge: false });
    interaction.id = 'confirmation';
    const member = mockDeep<GuildMember>();
    member.permissions.has.mockReturnValue(true);
    vi.mocked<(options: FetchMemberOptions) => Promise<GuildMember>>(interaction.guild!.members.fetch).mockResolvedValue(member);
    const button = mockDeep<ButtonInteraction>();
    Object.assign(button, { guild: interaction.guild });
    const message = mockDeep<Message>();
    interaction.editReply.mockResolvedValueOnce(message);
    button.customId = 'birthday-no:confirmation';
    button.memberPermissions?.has.mockReturnValue(true);
    message.awaitMessageComponent.mockResolvedValue(button);
    await execute(interaction);
    expect(await getBirthday(interaction.guildId!, 'birthday-target')).toBeDefined();
    expect(message.awaitMessageComponent).toHaveBeenCalledWith(expect.objectContaining({ time: 60_000 }));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    expect(button.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    expect(button.editReply).toHaveBeenCalledWith('Cancelled.');
    expect(button.deleteReply).not.toHaveBeenCalled();
  });

  chatInputCommandInteractionTest('expires bulk removal', async ({ interaction }) => {
    await saveBirthday(interaction.guildId!, 'birthday-target', { day: 1, month: 1, birthYear: 1987, showAge: false });
    interaction.id = 'confirmation';
    const member = mockDeep<GuildMember>();
    member.permissions.has.mockReturnValue(true);
    vi.mocked<(options: FetchMemberOptions) => Promise<GuildMember>>(interaction.guild!.members.fetch).mockResolvedValue(member);
    const button = mockDeep<ButtonInteraction>();
    Object.assign(button, { guild: interaction.guild });
    const message = mockDeep<Message>();
    interaction.editReply.mockResolvedValueOnce(message);
    message.awaitMessageComponent.mockRejectedValue(new Error('Expired'));
    await execute(interaction);
    expect(await getBirthday(interaction.guildId!, 'birthday-target')).toBeDefined();
    expect(message.awaitMessageComponent).toHaveBeenCalledWith(expect.objectContaining({ time: 60_000 }));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    expect(interaction.editReply).toHaveBeenCalledWith({ content: 'Confirmation expired.', components: [] });
  });

  chatInputCommandInteractionTest('denies bulk removal after permission loss', async ({ interaction }) => {
    await saveBirthday(interaction.guildId!, 'birthday-target', { day: 1, month: 1, birthYear: 1987, showAge: false });
    interaction.id = 'confirmation';
    const member = mockDeep<GuildMember>();
    member.permissions.has.mockReturnValue(true);
    vi.mocked<(options: FetchMemberOptions) => Promise<GuildMember>>(interaction.guild!.members.fetch).mockResolvedValue(member);
    const button = mockDeep<ButtonInteraction>();
    Object.assign(button, { guild: interaction.guild });
    const message = mockDeep<Message>();
    interaction.editReply.mockResolvedValueOnce(message);
    button.customId = 'birthday-yes:confirmation';
    button.memberPermissions?.has.mockReturnValue(false);
    message.awaitMessageComponent.mockResolvedValue(button);
    await execute(interaction);
    expect(await getBirthday(interaction.guildId!, 'birthday-target')).toBeDefined();
    expect(message.awaitMessageComponent).toHaveBeenCalledWith(expect.objectContaining({ time: 60_000 }));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    expect(button.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    expect(button.editReply).toHaveBeenCalledWith('Administrator permission is required.');
    expect(button.deleteReply).toHaveBeenCalledOnce();
  });
});
