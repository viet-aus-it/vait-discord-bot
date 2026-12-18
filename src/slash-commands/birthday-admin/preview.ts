import { SlashCommandSubcommandBuilder } from 'discord.js';

import { getBirthdayChannel } from '../../server-settings/utils';
import { autoDismiss } from '../../shared/discord/auto-dismiss';
import type { SlashCommandHandler, Subcommand } from '../../shared/discord/slash-command';
import { sydney } from '../../shared/lib/date';
import { setSpanAttributes } from '../../shared/telemetry/tracer';
import { announcementChannel, announcementPayloads } from '../birthday/announcements';

const data = new SlashCommandSubcommandBuilder()
  .setName('preview')
  .setDescription('Preview a birthday announcement privately')
  .addBooleanOption((o) => o.setName('multiple').setDescription('Preview multiple birthdays'));

export const execute: SlashCommandHandler = async (interaction) => {
  const guild = interaction.guild!;

  const channelId = await getBirthdayChannel(guild.id);
  const today = sydney(new Date()).date;

  if (!(await announcementChannel(guild, channelId))) {
    await interaction.editReply('Configure a valid announcement channel with the required bot permissions first.');

    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.skip_reason': 'invalid_channel' });
    autoDismiss(interaction, 15_000);
    return;
  }

  const sampleMembers = [{ userId: 'sample-1', age: 31 }];
  if (interaction.options.getBoolean('multiple')) sampleMembers.push({ userId: 'sample-2', age: 28 });

  await interaction.editReply(announcementPayloads(sampleMembers, today, true)[0]);

  setSpanAttributes({ 'bot.birthday.success': true });
  autoDismiss(interaction, 60_000);
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
