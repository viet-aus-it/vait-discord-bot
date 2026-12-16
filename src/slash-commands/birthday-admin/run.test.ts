import { MessageFlags, type GuildMember, type ButtonInteraction, type Message } from 'discord.js';
import { afterEach, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { getBirthday, saveBirthday } from '../birthday/utils';
import { execute } from './run';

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
  interaction.guild!.members.fetch.mockResolvedValue(member as never);
  const button = mockDeep<ButtonInteraction>();
  Object.assign(button, { guild: interaction.guild });
  const message = mockDeep<Message>();
  interaction.editReply.mockResolvedValueOnce(message);
  interaction.options.getBoolean.mockReturnValue(true);
  button.customId = 'birthday-no:confirmation';
  button.memberPermissions?.has.mockReturnValue(true);
  message.awaitMessageComponent.mockResolvedValue(button as never);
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
