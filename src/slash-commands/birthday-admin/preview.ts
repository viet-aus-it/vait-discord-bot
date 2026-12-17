import { SlashCommandSubcommandBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { sydney } from '../../utils/date';
import { setSpanAttributes } from '../../utils/tracer';
import { announcementChannel, announcementPayloads } from '../birthday/announcements';
import type { SlashCommandHandler, Subcommand } from '../builder';
import { getBirthdayChannel } from '../server-settings/utils';

const data: SlashCommandSubcommandBuilder = new SlashCommandSubcommandBuilder()
  .setName('preview')
  .setDescription('Preview a birthday announcement privately')
  .addBooleanOption((o) => o.setName('multiple').setDescription('Preview multiple birthdays'));

export const previewAnnouncement: SlashCommandHandler = async (interaction: ChatInputCommandInteraction): Promise<void> => {
  const guild: Guild = interaction.guild!;
  const channelId: string | null = await getBirthdayChannel(guild.id);
  const today: string = sydney(new Date()).date;
  if (!(await announcementChannel(guild, channelId))) {
    await interaction.editReply('Configure a valid announcement channel with the required bot permissions first.');
    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.skip_reason': 'invalid_channel' });
    autoDismiss(interaction, 15_000);
    return;
  }
  const sampleMembers: Parameters<typeof announcementPayloads>[0] = [{ userId: 'sample-1', age: 31 }];
  if (interaction.options.getBoolean('multiple')) sampleMembers.push({ userId: 'sample-2', age: 28 });
  await interaction.editReply(announcementPayloads(sampleMembers, today, true)[0]);
  setSpanAttributes({ 'bot.birthday.success': true });
  autoDismiss(interaction, 60_000);
};

export default { data, execute: previewAnnouncement } satisfies Subcommand;
