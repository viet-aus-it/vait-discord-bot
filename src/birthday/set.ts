import {
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  SlashCommandSubcommandBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  TextDisplayBuilder,
} from 'discord.js';
import { Result } from 'oxide.ts';

import { autoDismiss } from '../shared/discord/auto-dismiss';
import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { sydney } from '../shared/lib/date';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { describeBirthday, getBirthday, months, parseBirthday, saveBirthday } from './utils';

const data = new SlashCommandSubcommandBuilder().setName('set').setDescription('Register or edit your birthday');

export const execute: SlashCommandHandler = async (interaction) => {
  const guildId = interaction.guildId!;
  const userId = interaction.user.id;
  const customId = `birthday-set:${interaction.id}`;
  const day = new TextInputBuilder().setCustomId('day').setStyle(TextInputStyle.Short).setRequired(true).setMinLength(1).setMaxLength(2);
  const year = new TextInputBuilder().setCustomId('year').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(4);
  const month = new StringSelectMenuBuilder()
    .setCustomId('month')
    .setRequired(true)
    .addOptions(months.map((label, index) => ({ label, value: String(index + 1) })));
  const visibility = new StringSelectMenuBuilder()
    .setCustomId('age')
    .setRequired(true)
    .addOptions({ label: 'No', value: 'no', default: true }, { label: 'Yes', value: 'yes' });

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

  const submissionResult = await Result.safe(
    interaction.awaitModalSubmit({
      time: 120_000,
      filter: (modal) => modal.customId === customId && modal.user.id === userId && modal.guildId === guildId,
    })
  );
  // A timeout rejects, which is the expected "user walked away" path rather than a failure.
  if (submissionResult.isErr()) {
    setSpanAttributes({ 'bot.birthday.success': true, 'bot.birthday.skipped': true, 'bot.birthday.skip_reason': 'modal-not-submitted' });
    return;
  }

  const submission = submissionResult.unwrap();

  const save = async () => {
    const values = parseBirthday(
      submission.fields.getTextInputValue('day').trim(),
      submission.fields.getStringSelectValues('month')[0],
      (submission.fields.getTextInputValue('year') ?? '').trim(),
      submission.fields.getStringSelectValues('age')[0] === 'yes',
      sydney(new Date()).date
    );

    if (typeof values === 'string') {
      await submission.reply({ content: values, flags: MessageFlags.Ephemeral });

      setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.reason': 'invalid-registration' });
      autoDismiss(submission, 15_000);
      return;
    }

    await submission.deferReply({ flags: MessageFlags.Ephemeral });

    const row = await getBirthday(guildId, userId);

    setSpanAttributes({ 'bot.birthday.registration_exists': Boolean(row) });

    const saved = await saveBirthday(guildId, userId, values);
    await submission.editReply(`Birthday saved: ${describeBirthday(saved)}`);

    setSpanAttributes({
      'bot.birthday.success': true,
      'bot.birthday.birth_year_provided': saved.birthYear !== null,
      'bot.birthday.age_display_enabled': saved.showAge,
    });

    autoDismiss(submission, 5_000);
  };

  const result = await Result.safe(save());
  if (result.isErr()) {
    const error = result.unwrapErr();
    recordSpanError(error, 'err-birthday-save-failed');

    logger.error('[birthday]: Save failed', { userId, guildId, error, stack: error instanceof Error ? error.stack : undefined });

    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.reason': 'save-failed' });

    if (submission.deferred) await submission.editReply('Could not save your birthday. Please try again.');
    else if (!submission.replied) await submission.reply({ content: 'Could not save your birthday.', flags: MessageFlags.Ephemeral });
  }
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
