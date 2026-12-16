import { ChannelType, PermissionsBitField, type Guild, type GuildMember, type TextChannel } from 'discord.js';
import { expect, it, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { getDbClient } from '../../clients/db';
import { processBirthdayGuild } from './announcements';
import { execute } from './index';
import { saveBirthday, saveSettings, settingsFor, sydney } from './utils';

function announcementGuild(guildId: string) {
  const guild = mockDeep<Guild>();
  guild.id = guildId;
  const channel = mockDeep<TextChannel>();
  channel.id = 'birthday-channel';
  channel.guildId = guild.id;
  channel.type = ChannelType.GuildText;
  channel.permissionsFor.mockReturnValue(new PermissionsBitField(PermissionsBitField.Flags.Administrator));
  const member = mockDeep<GuildMember>();
  Object.assign(guild.members, { me: member });
  guild.members.fetch.mockResolvedValue(member as never);
  guild.channels.fetch.mockResolvedValue(channel as never);
  return { guild, channel };
}

it('serialises scheduled and manual runs and retries a failed delivery', async () => {
  const { guild, channel } = announcementGuild('birthday-processor');
  const today = sydney(new Date()).date;
  const [year, month, day] = today.split('-').map(Number);
  await saveSettings(guild.id, { birthdayChannel: channel.id });
  await saveBirthday(guild.id, '123', { day, month, birthYear: year - 32, showAge: true });
  const session = await getDbClient().$client.connect();
  try {
    await session.query('select pg_advisory_lock(934216, hashtext($1))', [guild.id]);
    await expect(processBirthdayGuild(guild, 'manual')).resolves.toContain('already running');
    expect(channel.send).not.toHaveBeenCalled();
  } finally {
    await session.query('select pg_advisory_unlock(934216, hashtext($1))', [guild.id]);
    session.release();
  }
  channel.send.mockRejectedValueOnce(new Error('Temporary failure'));
  await expect(processBirthdayGuild(guild, 'manual')).rejects.toThrow('Temporary failure');
  expect((await settingsFor(guild.id))?.birthdayProcessedDate).toBeNull();
  await expect(processBirthdayGuild(guild, 'manual')).resolves.toBe('Announced 1 birthday(s).');
  expect(channel.send.mock.lastCall?.[0]).toEqual(
    expect.objectContaining({
      allowedMentions: { parse: [], users: ['123'] },
      embeds: [expect.objectContaining({ description: expect.stringContaining('Turning 32!') })],
    })
  );
  expect((await settingsFor(guild.id))?.birthdayProcessedDate).toBe(today);
  await expect(processBirthdayGuild(guild, 'manual')).resolves.toContain('already processed');
  await expect(processBirthdayGuild(guild, 'force')).resolves.toBe('Announced 1 birthday(s).');
});

chatInputCommandInteractionTest('includes late registrations and updates in upcoming, manual, forced and delayed scheduled runs', async ({ interaction }) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    const { guild, channel } = announcementGuild(interaction.guildId!);
    const scheduled = announcementGuild('scheduled-birthdays');
    const date = { day: 10, month: 7, birthYear: null, showAge: false };
    interaction.options.getSubcommand.mockReturnValue('upcoming');
    interaction.guild!.members.fetch.mockImplementation(guild.members.fetch);
    vi.setSystemTime(new Date('2026-07-09T21:00:00Z'));
    await saveSettings(guild.id, { birthdayChannel: channel.id });
    await saveSettings(scheduled.guild.id, { birthdayChannel: scheduled.channel.id });
    await saveBirthday(guild.id, '111', { ...date, day: 11 });
    await saveBirthday(scheduled.guild.id, '444', date);
    await expect(processBirthdayGuild(scheduled.guild, 'scheduled')).resolves.toContain('before 09:00');
    expect(scheduled.channel.send).not.toHaveBeenCalled();
    await expect(processBirthdayGuild(scheduled.guild, 'manual')).resolves.toBe('Announced 1 birthday(s).');

    vi.setSystemTime(new Date('2026-07-10T00:30:00Z'));
    const updated = await saveBirthday(guild.id, '111', date);
    expect(updated.updatedAt.toISOString()).toBe('2026-07-10T00:30:00.000Z');
    await saveBirthday(guild.id, '222', date);
    await execute(interaction);
    expect(interaction.editReply).toHaveBeenCalledWith({
      content: 'Upcoming birthdays\n**2026-07-10**\n<@111>\n<@222>',
      allowedMentions: { parse: [] },
    });
    await expect(processBirthdayGuild(guild, 'manual')).resolves.toBe('Announced 2 birthday(s).');
    expect(channel.send.mock.lastCall?.[0]).toMatchObject({ allowedMentions: { users: ['111', '222'] } });

    await saveBirthday(guild.id, '333', date);
    await expect(processBirthdayGuild(guild, 'manual')).resolves.toContain('already processed');
    await expect(processBirthdayGuild(guild, 'force')).resolves.toBe('Announced 3 birthday(s).');
    expect(channel.send.mock.lastCall?.[0]).toMatchObject({ allowedMentions: { users: ['111', '222', '333'] } });

    const delayed = announcementGuild('delayed-birthdays');
    await saveSettings(delayed.guild.id, { birthdayChannel: delayed.channel.id });
    await saveBirthday(delayed.guild.id, '555', date);
    vi.setSystemTime(new Date('2026-07-10T03:00:00Z'));
    await expect(processBirthdayGuild(delayed.guild, 'scheduled')).resolves.toBe('Announced 1 birthday(s).');
    expect(delayed.channel.send.mock.lastCall?.[0]).toMatchObject({ allowedMentions: { users: ['555'] } });
    await expect(processBirthdayGuild(delayed.guild, 'scheduled')).resolves.toContain('already processed');
  } finally {
    vi.useRealTimers();
  }
});
