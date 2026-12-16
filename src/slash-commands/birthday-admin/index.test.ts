import { ChannelType, MessageFlags, PermissionsBitField, type ButtonInteraction, type GuildMember, type Message, type TextChannel } from 'discord.js';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { getBirthday, saveBirthday, saveSettings, settingsFor } from '../birthday/utils';
import { execute } from './index';

const commands = ['set-channel', 'view-channel', 'clear-channel', 'set-language', 'remove', 'remove-all', 'stats', 'test', 'run'];
const admin = new PermissionsBitField(PermissionsBitField.Flags.Administrator);

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => vi.useRealTimers());

chatInputCommandInteractionTest('starts dismissal only after Discord acknowledges the reply', async ({ interaction }) => {
  interaction.memberPermissions?.has.mockReturnValue(false);
  const reply = mockDeep<Message>();
  let sent!: () => void;
  interaction.reply.mockImplementation(
    () =>
      new Promise((resolve) => {
        sent = () => resolve(reply as never);
      })
  );
  const execution = execute(interaction);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(interaction.deleteReply).not.toHaveBeenCalled();
  sent();
  await execution;
  await vi.advanceTimersByTimeAsync(10_000);
  expect(interaction.deleteReply).toHaveBeenCalledOnce();
});

for (const scenario of ['cancel', 'expired', 'permission lost', 'force cancel']) {
  chatInputCommandInteractionTest(`confirmation does not mutate registrations when ${scenario}`, async ({ interaction }) => {
    interaction.id = 'confirmation';
    interaction.user.id = 'admin';
    interaction.inCachedGuild.mockReturnValue(true);
    interaction.memberPermissions?.has.mockReturnValue(true);
    const member = mockDeep<GuildMember>();
    member.permissions.has.mockReturnValue(true);
    interaction.member = member;
    interaction.guild!.members.fetch.mockResolvedValue(member as never);
    interaction.options.getSubcommand.mockReturnValue(scenario === 'force cancel' ? 'run' : 'remove-all');
    interaction.options.getBoolean.mockReturnValue(scenario === 'force cancel');
    await saveBirthday(interaction.guildId!, 'retained', { day: 1, month: 1, birthYear: null, showAge: false });
    const message = mockDeep<Message>();
    const button = mockDeep<ButtonInteraction>();
    Object.assign(button, { guild: interaction.guild });
    button.customId = scenario === 'permission lost' ? 'birthday-yes:confirmation' : 'birthday-no:confirmation';
    button.memberPermissions?.has.mockReturnValue(scenario !== 'permission lost');
    if (scenario === 'expired') message.awaitMessageComponent.mockRejectedValue(new Error('Expired'));
    else message.awaitMessageComponent.mockResolvedValue(button as never);
    interaction.editReply.mockResolvedValueOnce(message);
    await execute(interaction);
    expect(await getBirthday(interaction.guildId!, 'retained')).toBeDefined();
    expect(message.awaitMessageComponent).toHaveBeenCalledWith(expect.objectContaining({ time: 60_000 }));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(button.deleteReply).toHaveBeenCalledTimes(scenario === 'permission lost' ? 1 : 0);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    if (scenario === 'expired') expect(interaction.editReply).toHaveBeenCalledWith({ content: 'Confirmation expired.', components: [] });
    else {
      expect(button.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
      expect(button.editReply).toHaveBeenCalledWith(scenario === 'permission lost' ? 'Administrator permission is required.' : 'Cancelled.');
    }
  });
}

for (const sub of commands) {
  chatInputCommandInteractionTest(`regular members cannot use birthday-admin ${sub}`, async ({ interaction }) => {
    interaction.options.getSubcommand.mockReturnValue(sub);
    interaction.memberPermissions?.has.mockReturnValue(false);
    await execute(interaction);
    expect(interaction.reply).toHaveBeenCalledWith({ content: 'Administrator permission is required in this server.', flags: MessageFlags.Ephemeral });
    expect(interaction.deferReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledOnce();
  });

  chatInputCommandInteractionTest(`administrator can use birthday-admin ${sub} privately`, async ({ interaction }) => {
    const guildId = interaction.guildId!;
    interaction.id = 'admin-interaction';
    interaction.user.id = 'admin';
    interaction.memberPermissions?.has.mockReturnValue(true);
    interaction.inCachedGuild.mockReturnValue(true);
    const member = mockDeep<GuildMember>();
    member.permissions.has.mockReturnValue(true);
    interaction.member = member;
    Object.assign(interaction.guild!.members, { me: member });
    interaction.guild!.members.fetch.mockResolvedValue(member as never);
    interaction.options.getSubcommand.mockReturnValue(sub);
    const channel = mockDeep<TextChannel>();
    channel.id = 'birthday-channel';
    channel.guildId = guildId;
    channel.type = ChannelType.GuildText;
    channel.permissionsFor.mockReturnValue(admin);
    interaction.guild!.channels.fetch.mockResolvedValue(channel as never);
    interaction.options.getChannel.mockReturnValue(channel as never);
    interaction.options.getString.mockReturnValue('vi');
    interaction.options.getUser.mockReturnValue({ id: 'birthday-target' } as never);
    const target = await saveBirthday(guildId, 'birthday-target', { day: 1, month: 1, birthYear: 1987, showAge: false });
    if (sub === 'clear-channel' || sub === 'test') await saveSettings(guildId, { birthdayChannel: channel.id });
    const button = mockDeep<ButtonInteraction>();
    button.customId = 'birthday-yes:admin-interaction';
    Object.assign(button, { guild: interaction.guild });
    button.memberPermissions?.has.mockReturnValue(true);
    const message = mockDeep<Message>();
    message.awaitMessageComponent.mockResolvedValue(button as never);
    if (sub === 'remove-all') interaction.editReply.mockResolvedValueOnce(message);
    await execute(interaction);
    expect(interaction.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    expect(JSON.stringify(interaction.editReply.mock.calls)).not.toContain('1987');
    switch (sub) {
      case 'set-channel':
        expect((await settingsFor(guildId))?.birthdayChannel).toBe(channel.id);
        break;
      case 'view-channel':
        expect(interaction.editReply).toHaveBeenCalledWith('Announcements are disabled.');
        break;
      case 'clear-channel':
        expect((await settingsFor(guildId))?.birthdayChannel).toBeNull();
        break;
      case 'set-language':
        expect((await settingsFor(guildId))?.birthdayLanguage).toBe('vi');
        break;
      case 'remove':
        expect(await getBirthday(guildId, target.userId)).toBeUndefined();
        break;
      case 'remove-all':
        expect(button.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
        expect(button.editReply).toHaveBeenCalledWith('Removed 1 birthday registration(s).');
        break;
      case 'stats':
        expect(interaction.editReply).toHaveBeenCalledWith(expect.stringContaining('Registrations: 1'));
        break;
      case 'test':
        expect(interaction.editReply).toHaveBeenCalledWith(expect.objectContaining({ allowedMentions: { parse: [], users: [] } }));
        expect(channel.send).not.toHaveBeenCalled();
        expect((await settingsFor(guildId))?.birthdayProcessedDate).toBeNull();
        break;
      case 'run':
        expect(interaction.editReply).toHaveBeenCalledWith('Birthday announcements are disabled.');
        break;
    }
    const delay = sub === 'view-channel' ? 30_000 : ['stats', 'test'].includes(sub) ? 60_000 : sub === 'run' ? 15_000 : 5_000;
    const reply = sub === 'remove-all' ? button : interaction;
    await vi.advanceTimersByTimeAsync(delay - 1);
    expect(reply.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(reply.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
  });
}
