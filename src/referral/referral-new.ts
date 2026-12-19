import { addDays, getUnixTime } from 'date-fns';
import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { parseDate } from './parse-date';
import { autocomplete } from './referral-autocomplete';
import { services } from './services';
import { createReferralCode, findExistingReferralCode } from './utils';

export const DEFAULT_EXPIRY_DAYS_FROM_NOW = 30;
export { autocomplete };

export const data = new SlashCommandSubcommandBuilder()
  .setName('new')
  .setDescription('add new referral code/link for service')
  .addStringOption((option) =>
    option.setName('service').setDescription('service to refer(type more than 3 characters to see suggestion)').setRequired(true).setAutocomplete(true)
  )
  .addStringOption((option) => option.setName('link_or_code').setDescription('referral link or code').setRequired(true))
  .addStringOption((option) =>
    option
      .setName('expiry_date')
      .setDescription(`when the code/link expired (DD/MM//YYYY). By default, it's ${DEFAULT_EXPIRY_DAYS_FROM_NOW} days from now.`)
      .setRequired(false)
  );

export const execute: SlashCommandHandler = async (interaction) => {
  const code = interaction.options.getString('link_or_code', true);
  const service = interaction.options.getString('service', true).toLowerCase();
  logger.info(`[referral-new]: Adding new referral code for ${service} with code/link: ${code}`);

  const hasService = services.find((option) => option.toLowerCase() === service);
  if (!hasService) {
    logger.info(`[referral-new]: No service named ${service}.`);
    await interaction.reply({ content: `No service named ${service}, ask the admin to add it`, flags: MessageFlags.Ephemeral });
    return;
  }

  const expiryDateInput = interaction.options.getString('expiry_date', false);
  let expiryDate: Date;

  if (expiryDateInput) {
    const [parseDateCase, parsedExpiryDate] = parseDate(expiryDateInput);

    if (parseDateCase === 'INVALID_DATE') {
      logger.info(`[referral-new]: expiry_date is invalid date format input:${expiryDateInput}`);
      await interaction.reply({ content: 'expiry_date is an invalid date. Please use the format DD/MM/YYYY.', flags: MessageFlags.Ephemeral });
      return;
    }
    if (parseDateCase === 'EXPIRED_DATE') {
      logger.info(`[referral-new]: expiry_date is already expired input:${expiryDateInput}`);
      await interaction.reply({ content: 'expiry_date has already expired', flags: MessageFlags.Ephemeral });
      return;
    }

    expiryDate = parsedExpiryDate;
  } else {
    expiryDate = addDays(new Date(), DEFAULT_EXPIRY_DAYS_FROM_NOW);
  }

  const { guildId } = interaction;
  if (!guildId) {
    await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
    return;
  }

  const userId = interaction.user.id;
  const nickname = interaction.user.displayName;

  const findOp = await Result.safe(findExistingReferralCode({ userId, guildId, service }));
  if (findOp.isErr()) {
    recordSpanError(findOp.unwrapErr(), 'err-referral-new-search-failed');
    setSpanAttributes({ 'bot.referral.success': false, 'bot.referral.reason': 'search-code' });
    logger.error('[referral-new]: Error while searching for referral code', findOp.unwrapErr());
    await interaction.reply({ content: 'This might be an error with the database. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  const existingReferralCode = findOp.unwrap();
  if (existingReferralCode) {
    logger.warn(`[referral-new]: Referral code for ${service} by ${nickname} already exists.`);
    setSpanAttributes({ 'bot.referral.success': false, 'bot.referral.reason': 'duplicate' });
    await interaction.reply({ content: `You have already entered the referral code for ${service}.`, flags: MessageFlags.Ephemeral });
    return;
  }

  const createOp = await Result.safe(createReferralCode({ userId, guildId, service, code, expiryDate }));
  if (createOp.isErr()) {
    recordSpanError(createOp.unwrapErr(), 'err-referral-new-create-failed');
    setSpanAttributes({ 'bot.referral.success': false, 'bot.referral.reason': 'create-code' });
    logger.error('[referral-new]: Error while creating referral code', createOp.unwrapErr());
    await interaction.reply({
      content: 'Failed to add referral code. This might be an error with the database. Please try again later.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  setSpanAttributes({ 'bot.referral.service': service, 'bot.referral.success': true });
  const newReferralCode = createOp.unwrap();
  await interaction.reply(
    `${nickname} just added referral code ${newReferralCode.code} in ${newReferralCode.service} expired on <t:${getUnixTime(newReferralCode.expiryDate)}:D>`
  );
};

const command: Subcommand = {
  data,
  execute,
  autocomplete,
};

export default command;
