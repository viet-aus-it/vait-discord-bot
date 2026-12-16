import { SlashCommandSubcommandBuilder, type ChatInputCommandInteraction } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { sydney } from '../../utils/date';
import { setSpanAttributes } from '../../utils/tracer';
import { announcementChannel, announcementPayloads } from '../birthday/announcements';
import { getServerChannelSettings } from '../server-settings/utils';

const data = new SlashCommandSubcommandBuilder()
  .setName('test')
  .setDescription('Preview an announcement privately')
  .addBooleanOption((o) => o.setName('multiple').setDescription('Preview multiple birthdays'));

export async function execute(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild!;
  const settings = await getServerChannelSettings(guild.id);
  const today = sydney(new Date()).date;
  if (!(await announcementChannel(guild, settings?.birthdayChannel))) {
    await interaction.editReply('Configure a valid announcement channel with the required bot permissions first.');
    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.skip_reason': 'invalid_channel' });
    autoDismiss(interaction, 15_000);
    return;
  }
  const sample = [{ userId: 'sample-1', age: 31 }];
  if (interaction.options.getBoolean('multiple')) sample.push({ userId: 'sample-2', age: 28 });
  await interaction.editReply(announcementPayloads(sample, today, true)[0]);
  setSpanAttributes({ 'bot.birthday.success': true });
  autoDismiss(interaction, 60_000);
}

export default { data, execute };
