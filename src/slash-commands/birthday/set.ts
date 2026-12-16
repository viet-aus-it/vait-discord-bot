import {
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  SlashCommandSubcommandBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  TextDisplayBuilder,
  type ChatInputCommandInteraction,
} from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { sydney } from '../../utils/date';
import { setSpanAttributes } from '../../utils/tracer';
import { birthdayError, describeBirthday, getBirthday, months, parseBirthday, saveBirthday } from './utils';

const data = new SlashCommandSubcommandBuilder().setName('set').setDescription('Register or edit your birthday');

export async function execute(interaction: ChatInputCommandInteraction) {
  const guildId = interaction.guildId!;
  const userId = interaction.user.id;
  const row = await getBirthday(guildId, userId);
  setSpanAttributes({ 'bot.birthday.registration_exists': Boolean(row) });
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
  if (!submission) {
    setSpanAttributes({ 'bot.birthday.skipped': true, 'bot.birthday.skip_reason': 'modal_not_submitted' });
    return;
  }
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
      setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.skip_reason': 'invalid_registration' });
      autoDismiss(submission, 15_000);
      return;
    }
    await submission.deferReply({ flags: MessageFlags.Ephemeral });
    const saved = await saveBirthday(guildId, userId, values);
    await submission.editReply(`Birthday saved: ${describeBirthday(saved)}`);
    setSpanAttributes({
      'bot.birthday.success': true,
      'bot.birthday.birth_year_provided': saved.birthYear !== null,
      'bot.birthday.age_display_enabled': saved.showAge,
    });
    autoDismiss(submission, 5_000);
  } catch {
    birthdayError('save');
    if (submission.deferred) await submission.editReply('Could not save your birthday. Please try again.');
    else if (!submission.replied) await submission.reply({ content: 'Could not save your birthday.', flags: MessageFlags.Ephemeral });
  }
}

export default { data, execute };
