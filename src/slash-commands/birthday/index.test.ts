import { MessageFlags, type GuildMember, type Message, type ModalSubmitInteraction } from 'discord.js';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { getDbClient } from '../../clients/db';
import { birthday, user } from '../../clients/db/schema/schema';
import { execute } from './index';
import { getBirthday, saveBirthday, sydney } from './utils';

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => vi.useRealTimers());

for (const sub of ['set', 'me', 'remove', 'upcoming']) {
  chatInputCommandInteractionTest(`regular members can use birthday ${sub}`, async ({ interaction }) => {
    interaction.options.getSubcommand.mockReturnValue(sub);
    interaction.user.id = 'birthday-member';
    if (sub === 'set') {
      const modal = mockDeep<ModalSubmitInteraction>();
      modal.fields.getTextInputValue.mockImplementation((id) => (id === 'day' ? '29' : '2000'));
      modal.fields.getStringSelectValues.mockImplementation((id) => (id === 'month' ? ['2'] : ['yes']));
      interaction.awaitModalSubmit.mockResolvedValue(modal);
      expect(await getDbClient().query.user.findFirst({ where: { id: interaction.user.id } })).toBeUndefined();
      await execute(interaction);
      expect(interaction.showModal).toHaveBeenCalledOnce();
      expect(modal.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
      expect(modal.editReply).toHaveBeenCalledWith('Birthday saved: 29 February 2000. Display age: Yes.');
      expect(await getBirthday(interaction.guildId!, interaction.user.id)).toMatchObject({ birthYear: 2000, showAge: true });
      await vi.advanceTimersByTimeAsync(4_999);
      expect(modal.deleteReply).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(modal.deleteReply).toHaveBeenCalledOnce();
      return;
    }
    if (sub === 'me' || sub === 'remove') {
      await saveBirthday(interaction.guildId!, interaction.user.id, { day: 29, month: 2, birthYear: 2000, showAge: false });
    }
    await execute(interaction);
    expect(interaction.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    if (sub === 'me') expect(interaction.editReply).toHaveBeenCalledWith('29 February 2000. Display age: No.');
    if (sub === 'remove') expect(await getBirthday(interaction.guildId!, interaction.user.id)).toBeUndefined();
    if (sub === 'upcoming') expect(interaction.editReply).toHaveBeenCalledWith({ content: 'No upcoming birthdays.', allowedMentions: { parse: [] } });
    const delay = sub === 'remove' ? 5_000 : sub === 'me' ? 30_000 : 60_000;
    await vi.advanceTimersByTimeAsync(delay - 1);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
  });
}

chatInputCommandInteractionTest('rejects visibility without a year without changing saved consent', async ({ interaction }) => {
  interaction.options.getSubcommand.mockReturnValue('set');
  interaction.user.id = 'birthday-member';
  await saveBirthday(interaction.guildId!, interaction.user.id, { day: 29, month: 2, birthYear: 2000, showAge: true });
  const modal = mockDeep<ModalSubmitInteraction>();
  modal.fields.getTextInputValue.mockImplementation((id) => (id === 'day' ? '29' : ''));
  modal.fields.getStringSelectValues.mockImplementation((id) => (id === 'month' ? ['2'] : ['yes']));
  interaction.awaitModalSubmit.mockResolvedValue(modal);
  await execute(interaction);
  expect(modal.reply).toHaveBeenCalledWith({ content: 'Enter a birth year to display your age, or select No.', flags: MessageFlags.Ephemeral });
  expect(await getBirthday(interaction.guildId!, interaction.user.id)).toMatchObject({ birthYear: 2000, showAge: true });
  await vi.advanceTimersByTimeAsync(14_999);
  expect(modal.deleteReply).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(modal.deleteReply).toHaveBeenCalledOnce();
});

chatInputCommandInteractionTest('dismisses every ephemeral upcoming page by its own message ID', async ({ interaction }) => {
  const [, month, day] = sydney(new Date()).date.split('-').map(Number);
  const db = getDbClient();
  const ids = Array.from({ length: 200 }, (_, index) => String(100_000_000_000_000_000n + BigInt(index)));
  await db.insert(user).values(ids.map((id) => ({ id })));
  await db.insert(birthday).values(ids.map((userId) => ({ userId, day, month, guildId: interaction.guildId! })));
  interaction.options.getSubcommand.mockReturnValue('upcoming');
  interaction.guild!.members.fetch.mockResolvedValue(mockDeep<GuildMember>() as never);
  for (const id of ['page-2', 'page-3']) {
    const page = mockDeep<Message>();
    page.id = id;
    interaction.followUp.mockResolvedValueOnce(page);
  }
  await execute(interaction);
  expect(interaction.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
  expect(interaction.followUp).toHaveBeenCalledTimes(2);
  for (const [page] of interaction.followUp.mock.calls) {
    expect(page).toMatchObject({ flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
  }
  await vi.advanceTimersByTimeAsync(59_999);
  expect(interaction.deleteReply).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(interaction.deleteReply.mock.calls).toEqual([['@original'], ['page-2'], ['page-3']]);
});
