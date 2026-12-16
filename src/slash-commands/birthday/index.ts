import {
  InteractionContextType,
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  TextDisplayBuilder,
  type ChatInputCommandInteraction,
} from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import type { SlashCommand } from '../builder';
import {
  birthdayError,
  describeBirthday,
  getBirthday,
  isCurrentMember,
  listBirthdays,
  months,
  parseBirthday,
  removeBirthdays,
  saveBirthday,
  sydney,
  upcomingDate,
} from './utils';

const data = new SlashCommandBuilder()
  .setName('birthday')
  .setDescription('Manage or view server birthdays')
  .setContexts(InteractionContextType.Guild)
  .addSubcommand((s) => s.setName('set').setDescription('Register or edit your birthday'))
  .addSubcommand((s) => s.setName('me').setDescription('View your birthday'))
  .addSubcommand((s) => s.setName('remove').setDescription('Remove your birthday'))
  .addSubcommand((s) => s.setName('upcoming').setDescription('View birthdays in the next 30 days'));

async function register(interaction: ChatInputCommandInteraction, guildId: string) {
  const userId = interaction.user.id;
  const row = await getBirthday(guildId, userId);
  const customId = `birthday-set:${interaction.id}`;
  const day = new TextInputBuilder().setCustomId('day').setStyle(TextInputStyle.Short).setRequired(true).setMinLength(1).setMaxLength(2);
  const year = new TextInputBuilder().setCustomId('year').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(4);
  if (row) day.setValue(String(row.day));
  if (row?.birthYear != null) year.setValue(String(row.birthYear).padStart(4, '0'));
  const month = new StringSelectMenuBuilder()
    .setCustomId('month')
    .setRequired(true)
    .addOptions(months.map((label, index) => ({ label, value: String(index + 1), default: row?.month === index + 1 })));
  const visibility = new StringSelectMenuBuilder()
    .setCustomId('age')
    .setRequired(true)
    .addOptions({ label: 'No', value: 'no', default: !row?.showAge }, { label: 'Yes', value: 'yes', default: !!row?.showAge });
  await interaction.showModal(
    new ModalBuilder()
      .setCustomId(customId)
      .setTitle('Your birthday')
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent('Your day and month appear in upcoming birthdays and announcements. Your birth year stays private.')
      )
      .addLabelComponents(
        new LabelBuilder().setLabel('Day').setTextInputComponent(day),
        new LabelBuilder().setLabel('Month').setStringSelectMenuComponent(month),
        new LabelBuilder().setLabel('Birth year (optional)').setTextInputComponent(year),
        new LabelBuilder().setLabel('Display age in announcements?').setStringSelectMenuComponent(visibility)
      )
  );
  const submission = await interaction
    .awaitModalSubmit({
      time: 120_000,
      filter: (modal) => modal.customId === customId && modal.user.id === userId && modal.guildId === guildId,
    })
    .catch(() => null);
  if (!submission) return;
  try {
    const values = parseBirthday(
      submission.fields.getTextInputValue('day').trim(),
      submission.fields.getStringSelectValues('month')[0],
      (submission.fields.getTextInputValue('year') ?? '').trim(),
      submission.fields.getStringSelectValues('age')[0] === 'yes',
      sydney(new Date()).date
    );
    if (typeof values === 'string') {
      await submission.reply({ content: values, flags: MessageFlags.Ephemeral });
      autoDismiss(submission, 15_000);
      return;
    }
    await submission.deferReply({ flags: MessageFlags.Ephemeral });
    const saved = await saveBirthday(guildId, userId, values);
    await submission.editReply(`Birthday saved: ${describeBirthday(saved)}`);
    autoDismiss(submission, 5_000);
  } catch {
    birthdayError('save');
    if (submission.deferred) await submission.editReply('Could not save your birthday. Please try again.');
    else if (!submission.replied) await submission.reply({ content: 'Could not save your birthday.', flags: MessageFlags.Ephemeral });
  }
}

export const execute: SlashCommand['execute'] = async (interaction) => {
  try {
    if (!interaction.guildId) {
      await interaction.reply({ content: 'Use this command in a server.', flags: MessageFlags.Ephemeral });
      autoDismiss(interaction, 15_000);
      return;
    }
    const guildId = interaction.guildId;
    const { id } = interaction.user;
    const sub = interaction.options.getSubcommand();
    if (sub === 'set') return await register(interaction, guildId);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    if (sub === 'me') {
      const row = await getBirthday(guildId, id);
      await interaction.editReply(row ? describeBirthday(row) : 'You have not registered a birthday.');
      autoDismiss(interaction, 30_000);
    } else if (sub === 'remove') {
      const removed = await removeBirthdays(guildId, id);
      await interaction.editReply(removed ? 'Birthday removed.' : 'You have not registered a birthday.');
      if (removed) autoDismiss(interaction, 5_000);
    } else if (sub === 'upcoming') {
      const today = sydney(new Date()).date;
      const guild = interaction.guild ?? (await interaction.client.guilds.fetch(guildId));
      const groups = new Map<string, string[]>();
      for (const row of await listBirthdays(guildId)) {
        const date = upcomingDate(row, today);
        if (date && (await isCurrentMember(guild, row.userId))) {
          const mentions = groups.get(date) ?? [];
          mentions.push(`<@${row.userId}>`);
          groups.set(date, mentions);
        }
      }
      const lines = [...groups.keys()].sort().flatMap((date) => [`**${date}**`, ...groups.get(date)!]);
      const pages = ['Upcoming birthdays'];
      for (const line of lines) {
        const index = pages.length - 1;
        if (pages[index].length + line.length + 1 > 2000) pages.push(line);
        else pages[index] += `\n${line}`;
      }
      const allowedMentions = { parse: [] as [] };
      await interaction.editReply({ content: lines.length ? pages[0] : 'No upcoming birthdays.', allowedMentions });
      autoDismiss(interaction, 60_000);
      for (const content of pages.slice(1)) {
        const followUp = await interaction.followUp({ content, allowedMentions, flags: MessageFlags.Ephemeral });
        autoDismiss(interaction, 60_000, followUp.id);
      }
    }
  } catch {
    birthdayError('command');
    if (interaction.deferred) await interaction.editReply('Could not complete the birthday command. Please try again.');
    else if (!interaction.replied) await interaction.reply({ content: 'Could not complete the birthday command.', flags: MessageFlags.Ephemeral });
  }
};

export default { data, execute } satisfies SlashCommand;
