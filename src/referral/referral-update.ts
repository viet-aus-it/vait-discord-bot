import { getUnixTime } from 'date-fns';
import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { parseDate } from './parse-date';
import { autocomplete } from './referral-autocomplete';
import { updateReferralCode } from './utils';

export { autocomplete };

export const data = new SlashCommandSubcommandBuilder()
  .setName('update')
  .setDescription('Update an existing referral code')
  .addStringOption((option) => option.setName('service').setDescription('Service name to update referral code for. This must be provided.').setRequired(true))
  .addStringOption((option) => option.setName('link_or_code').setDescription('New referral link or code').setRequired(false))
  .addStringOption((option) => option.setName('expiry_date').setDescription('New expiry date (DD/MM/YYYY)').setRequired(false));

export const execute: SlashCommandHandler = async (interaction) => {
  const userId = interaction.user.id;
  const guildId = interaction.guildId!;
  const service = interaction.options.getString('service', true);
  setSpanAttributes({ 'bot.referral.service': service });
  const code = interaction.options.getString('link_or_code');
  const expiryDateInput = interaction.options.getString('expiry_date');

  logger.info(`[referral-update]: Updating referral for service ${service} for user ${userId}`);

  if (!code && !expiryDateInput) {
    logger.info('[referral-update]: No fields to update');
    await interaction.reply({ content: 'Nothing to update. Please provide either a new link/code or expiry date.', flags: MessageFlags.Ephemeral });
    return;
  }

  let expiryDate: Date | undefined;
  if (expiryDateInput) {
    const [parseDateCase, parsedExpiryDate] = parseDate(expiryDateInput);

    if (parseDateCase === 'INVALID_DATE') {
      logger.info(`[referral-update]: expiry_date is invalid date format input:${expiryDateInput}`);
      await interaction.reply({ content: 'expiry_date is an invalid date. Please use the format DD/MM/YYYY.', flags: MessageFlags.Ephemeral });
      return;
    }
    if (parseDateCase === 'EXPIRED_DATE') {
      logger.info(`[referral-update]: expiry_date is already expired input:${expiryDateInput}`);
      await interaction.reply({ content: 'expiry_date has already expired', flags: MessageFlags.Ephemeral });
      return;
    }

    expiryDate = parsedExpiryDate;
  }

  const op = await Result.safe(
    updateReferralCode({
      service,
      userId,
      guildId,
      code: code ?? undefined,
      expiryDate,
    })
  );

  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-referral-update-failed');
    setSpanAttributes({ 'bot.referral.success': false, 'bot.referral.reason': 'update-failed' });
    logger.error('[referral-update]: Error while updating referral code', op.unwrapErr());
    await interaction.reply({ content: 'Failed to update referral code. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  const result = op.unwrap();
  if (result.count === 0) {
    logger.info(`[referral-update]: No referral found for service ${service} for user ${userId}`);
    await interaction.reply({
      content: `Cannot find referral code for service "${service}". Please check the service name and try again.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  setSpanAttributes({ 'bot.referral.success': true });
  logger.info(`[referral-update]: Successfully updated referral for service ${service}`);
  const updates = [];
  if (code) updates.push(`code: ${code}`);
  if (expiryDate) updates.push(`expires: <t:${getUnixTime(expiryDate)}:D>`);
  await interaction.reply(`Referral code for service "${service}" has been updated with ${updates.join(', ')}.`);
};

const command: Subcommand = {
  data,
  execute,
  autocomplete,
};

export default command;
