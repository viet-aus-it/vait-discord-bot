import { ChannelType, Collection, PermissionsBitField, type Guild, type GuildMember, type TextChannel } from 'discord.js';
import { expect, it, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { sydney } from '../../utils/date';
import { setBirthdayChannel, getBirthdayAnnouncementSettings } from '../server-settings/utils';
import { processBirthdayGuild } from './announcements';
import { execute } from './index';
import { saveBirthday } from './utils';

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
  guild.members.fetch.mockImplementation((options) => {
    const ids = (options as { user: string[] }).user;
    return Promise.resolve(new Collection(ids.map((id) => [id, member]))) as never;
  });
  guild.channels.fetch.mockResolvedValue(channel as never);
  return { guild, channel };
}

it('retries failed delivery and skips processed dates unless forced', async () => {
  const { guild, channel } = announcementGuild('birthday-processor');
  const today = sydney(new Date()).date;
  const [year, month, day] = today.split('-').map(Number);
  await setBirthdayChannel(guild.id, channel.id);
  await saveBirthday(guild.id, '123', { day, month, birthYear: year - 32, showAge: true });
  channel.send.mockRejectedValueOnce(new Error('Temporary failure'));
  await expect(processBirthdayGuild(guild, 'manual')).rejects.toThrow('Temporary failure');
  expect((await getBirthdayAnnouncementSettings(guild.id))?.birthdayProcessedDate).toBeNull();
  await expect(processBirthdayGuild(guild, 'manual')).resolves.toBe('Announced 1 birthday(s).');
  expect(channel.send.mock.lastCall?.[0]).toEqual(
    expect.objectContaining({
      allowedMentions: { parse: [], users: ['123'] },
      embeds: [expect.objectContaining({ description: expect.stringContaining('Turning 32!') })],
    })
  );
  expect((await getBirthdayAnnouncementSettings(guild.id))?.birthdayProcessedDate).toBe(today);
  await expect(processBirthdayGuild(guild, 'manual')).resolves.toContain('already processed');
  await expect(processBirthdayGuild(guild, 'force')).resolves.toBe('Announced 1 birthday(s).');
});

chatInputCommandInteractionTest('includes late registrations and updates in upcoming, manual, forced and delayed scheduled runs', async ({ interaction }) => {
  try {
    const { guild, channel } = announcementGuild(interaction.guildId!);
    const scheduled = announcementGuild('scheduled-birthdays');
    const date = { day: 10, month: 7, birthYear: null, showAge: false };
    interaction.options.getSubcommand.mockReturnValue('upcoming');
    interaction.guild!.members.fetch.mockImplementation(guild.members.fetch);
    vi.setSystemTime(new Date('2026-07-09T21:00:00Z'));
    await setBirthdayChannel(guild.id, channel.id);
    await setBirthdayChannel(scheduled.guild.id, scheduled.channel.id);
    await saveBirthday(guild.id, '111', { ...date, day: 11 });
    await saveBirthday(scheduled.guild.id, '444', date);
    await expect(processBirthdayGuild(scheduled.guild, 'scheduled')).resolves.toContain('before 09:00');
    expect(scheduled.channel.send).not.toHaveBeenCalled();
    await expect(processBirthdayGuild(scheduled.guild, 'manual')).resolves.toBe('Announced 1 birthday(s).');

    vi.setSystemTime(new Date('2026-07-10T00:30:00Z'));
    const updated = await saveBirthday(guild.id, '111', date);
    expect(updated.updatedAt.toISOString()).toBe('2026-07-10T00:30:00.000Z');
    await saveBirthday(guild.id, '222', date);
    await saveBirthday(guild.id, '999', { ...date, month: 10 });
    await saveBirthday(scheduled.guild.id, '888', date);
    await execute(interaction);
    expect(interaction.guild!.members.fetch).toHaveBeenCalledExactlyOnceWith({ user: ['111', '222'], withPresences: false });
    expect(interaction.editReply).toHaveBeenCalledWith({
      content: 'Upcoming birthdays\n**2026-07-10**\n<@111>\n<@222>',
      allowedMentions: { parse: [] },
    });
    await expect(processBirthdayGuild(guild, 'manual')).resolves.toBe('Announced 2 birthday(s).');
    expect(guild.members.fetch).toHaveBeenLastCalledWith({ user: ['111', '222'], withPresences: false });
    expect(channel.send.mock.lastCall?.[0]).toMatchObject({ allowedMentions: { users: ['111', '222'] } });

    await saveBirthday(guild.id, '333', date);
    await expect(processBirthdayGuild(guild, 'manual')).resolves.toContain('already processed');
    await expect(processBirthdayGuild(guild, 'force')).resolves.toBe('Announced 3 birthday(s).');
    expect(channel.send.mock.lastCall?.[0]).toMatchObject({ allowedMentions: { users: ['111', '222', '333'] } });

    const delayed = announcementGuild('delayed-birthdays');
    await setBirthdayChannel(delayed.guild.id, delayed.channel.id);
    await saveBirthday(delayed.guild.id, '555', date);
    vi.setSystemTime(new Date('2026-07-10T03:00:00Z'));
    await expect(processBirthdayGuild(delayed.guild, 'scheduled')).resolves.toBe('Announced 1 birthday(s).');
    expect(delayed.channel.send.mock.lastCall?.[0]).toMatchObject({ allowedMentions: { users: ['555'] } });
    await expect(processBirthdayGuild(delayed.guild, 'scheduled')).resolves.toContain('already processed');
  } finally {
    vi.useRealTimers();
  }
});

it('does not send or record a date after an incomplete membership lookup fails, then retries', async () => {
  const { guild, channel } = announcementGuild('membership-retry');
  const [, month, day] = sydney(new Date()).date.split('-').map(Number);
  await setBirthdayChannel(guild.id, channel.id);
  await saveBirthday(guild.id, '123', { day, month, birthYear: null, showAge: false });
  guild.members.fetch.mockResolvedValueOnce(new Collection() as never).mockRejectedValueOnce(new Error('Discord unavailable'));

  await expect(processBirthdayGuild(guild, 'manual')).rejects.toThrow('Discord unavailable');
  expect(channel.send).not.toHaveBeenCalled();
  expect((await getBirthdayAnnouncementSettings(guild.id))?.birthdayProcessedDate).toBeNull();

  await expect(processBirthdayGuild(guild, 'manual')).resolves.toBe('Announced 1 birthday(s).');
});

it('skips membership requests when nobody celebrates today', async () => {
  const { guild, channel } = announcementGuild('no-birthday-candidates');
  await expect(processBirthdayGuild(guild, 'manual')).resolves.toBe('Birthday announcements are disabled.');
  await setBirthdayChannel(guild.id, channel.id);

  await expect(processBirthdayGuild(guild, 'manual')).resolves.toBe('No eligible birthdays today.');
  expect(guild.members.fetch).not.toHaveBeenCalled();
  expect(channel.send).not.toHaveBeenCalled();
  await expect(processBirthdayGuild(guild, 'manual')).resolves.toContain('already processed');
});
