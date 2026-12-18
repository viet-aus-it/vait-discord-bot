import { ChannelType, Collection, PermissionsBitField } from 'discord.js';
import type { FetchMembersOptions, Guild, GuildBasedChannel, GuildMember, TextChannel } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { setBirthdayChannel, getBirthdayAnnouncementSettings } from '../../server-settings/utils';
import { sydney } from '../../shared/lib/date';
import { execute as runBirthdayAnnouncements } from '../birthday-admin/run';
import { processBirthdayGuild } from './announcements';
import { execute } from './index';
import { saveBirthday } from './utils';

const announcementGuild = (guildId: string, guild = mockDeep<Guild>()) => {
  guild.id = guildId;
  const channel = mockDeep<TextChannel>();
  channel.id = 'birthday-channel';
  channel.guildId = guild.id;
  channel.type = ChannelType.GuildText;
  channel.permissionsFor.mockReturnValue(new PermissionsBitField(PermissionsBitField.Flags.Administrator));
  const member = mockDeep<GuildMember>();
  Object.assign(guild.members, { me: member });
  vi.mocked<(options: FetchMembersOptions & { user: string[] }) => Promise<Collection<string, GuildMember>>>(guild.members.fetch).mockImplementation(
    async ({ user }) => new Collection(user.map((id) => [id, member]))
  );
  vi.mocked<(id: string) => Promise<GuildBasedChannel | null>>(guild.channels.fetch).mockResolvedValue(channel);
  return { guild, channel };
};

describe('birthday processor', () => {
  it('retries failed delivery and skips processed dates unless forced', async () => {
    const { guild, channel } = announcementGuild('birthday-processor');
    const today = sydney(new Date()).date;
    const [year, month, day] = today.split('-').map(Number);
    await setBirthdayChannel(guild.id, channel.id);
    await saveBirthday(guild.id, '123', { day, month, birthYear: year - 32, showAge: true });
    channel.send.mockRejectedValueOnce(new Error('Temporary failure'));
    await expect(processBirthdayGuild(guild)).rejects.toThrow('Temporary failure');
    expect((await getBirthdayAnnouncementSettings(guild.id))?.birthdayProcessedDate).toBeNull();
    await expect(processBirthdayGuild(guild)).resolves.toBe('Announced 1 birthday(s).');
    expect(channel.send.mock.lastCall?.[0]).toEqual(
      expect.objectContaining({
        allowedMentions: { parse: [], users: ['123'] },
        embeds: [expect.objectContaining({ description: expect.stringContaining('Turning 32!') })],
      })
    );
    expect((await getBirthdayAnnouncementSettings(guild.id))?.birthdayProcessedDate).toBe(today);
    await expect(processBirthdayGuild(guild)).resolves.toContain('already processed');
    await expect(processBirthdayGuild(guild, true)).resolves.toBe('Announced 1 birthday(s).');
  });

  chatInputCommandInteractionTest('includes late registrations and updates in upcoming, normal and forced runs', async ({ interaction }) => {
    try {
      const { guild, channel } = announcementGuild(interaction.guildId!);
      const date = { day: 10, month: 7, birthYear: null, showAge: false };
      interaction.options.getSubcommand.mockReturnValue('upcoming');
      interaction.guild!.members.fetch.mockImplementation(guild.members.fetch);
      vi.setSystemTime(new Date('2026-07-09T21:00:00Z'));
      await setBirthdayChannel(guild.id, channel.id);
      await saveBirthday(guild.id, '111', { ...date, day: 11 });
      vi.setSystemTime(new Date('2026-07-09T23:30:00Z'));
      const updated = await saveBirthday(guild.id, '111', date);
      expect(updated.updatedAt.toISOString()).toBe('2026-07-09T23:30:00.000Z');
      await saveBirthday(guild.id, '222', date);
      await saveBirthday(guild.id, '999', { ...date, month: 10 });
      await execute(interaction);
      expect(interaction.guild!.members.fetch).toHaveBeenCalledExactlyOnceWith({ user: ['111', '222'], withPresences: false });
      expect(interaction.editReply).toHaveBeenCalledWith({
        content: 'Upcoming birthdays\n**2026-07-10**\n<@111>\n<@222>',
        allowedMentions: { parse: [] },
      });
      await expect(processBirthdayGuild(guild)).resolves.toBe('Announced 2 birthday(s).');
      expect(guild.members.fetch).toHaveBeenLastCalledWith({ user: ['111', '222'], withPresences: false });
      expect(channel.send.mock.lastCall?.[0]).toMatchObject({ allowedMentions: { users: ['111', '222'] } });

      await saveBirthday(guild.id, '333', date);
      await expect(processBirthdayGuild(guild)).resolves.toContain('already processed');
      await expect(processBirthdayGuild(guild, true)).resolves.toBe('Announced 3 birthday(s).');
      expect(channel.send.mock.lastCall?.[0]).toMatchObject({ allowedMentions: { users: ['111', '222', '333'] } });
    } finally {
      vi.useRealTimers();
    }
  });

  chatInputCommandInteractionTest.for(['2026-07-09T21:00:00Z', '2026-07-10T03:00:00Z'])(
    'shares the processed date between both entry points at %s',
    async (time, { interaction }) => {
      try {
        const executionTime = new Date(time);
        vi.setSystemTime(executionTime);
        expect(Date.now()).toBe(executionTime.getTime());
        const { guild, channel } = announcementGuild(interaction.guildId!, interaction.guild!);
        await setBirthdayChannel(guild.id, channel.id);
        await saveBirthday(guild.id, '123', { day: 10, month: 7, birthYear: null, showAge: false });
        await runBirthdayAnnouncements(interaction);
        expect(interaction.editReply).toHaveBeenLastCalledWith('Announced 1 birthday(s).');
        await expect(processBirthdayGuild(guild)).resolves.toContain('already processed');

        vi.setSystemTime(new Date(executionTime.getTime() + 86_400_000));
        await saveBirthday(guild.id, '456', { day: 11, month: 7, birthYear: null, showAge: false });
        await expect(processBirthdayGuild(guild)).resolves.toBe('Announced 1 birthday(s).');
        expect((await getBirthdayAnnouncementSettings(guild.id))?.birthdayProcessedDate).toBe('2026-07-11');
        await runBirthdayAnnouncements(interaction);
        expect(interaction.editReply).toHaveBeenLastCalledWith(expect.stringContaining('birthdays were already processed.'));
        expect(channel.send).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    }
  );

  it('does not send or record a date after an incomplete membership lookup fails, then retries', async () => {
    const { guild, channel } = announcementGuild('membership-retry');
    const [, month, day] = sydney(new Date()).date.split('-').map(Number);
    await setBirthdayChannel(guild.id, channel.id);
    await saveBirthday(guild.id, '123', { day, month, birthYear: null, showAge: false });
    guild.members.fetch.mockResolvedValueOnce(new Collection()).mockRejectedValueOnce(new Error('Discord unavailable'));

    await expect(processBirthdayGuild(guild)).rejects.toThrow('Discord unavailable');
    expect(channel.send).not.toHaveBeenCalled();
    expect((await getBirthdayAnnouncementSettings(guild.id))?.birthdayProcessedDate).toBeNull();

    await expect(processBirthdayGuild(guild)).resolves.toBe('Announced 1 birthday(s).');
  });

  it('skips membership requests when nobody celebrates today', async () => {
    const { guild, channel } = announcementGuild('no-birthday-candidates');
    await expect(processBirthdayGuild(guild)).resolves.toBe('Birthday announcements are disabled.');
    await setBirthdayChannel(guild.id, channel.id);

    await expect(processBirthdayGuild(guild)).resolves.toBe('No eligible birthdays today.');
    expect(guild.members.fetch).not.toHaveBeenCalled();
    expect(channel.send).not.toHaveBeenCalled();
    await expect(processBirthdayGuild(guild)).resolves.toContain('already processed');
  });
});
