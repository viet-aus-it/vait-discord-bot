import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { autocomplete } from './referral-autocomplete';
import { deleteReferralCode } from './utils';

export { autocomplete };

export const data = new SlashCommandSubcommandBuilder()
  .setName('delete')
  .setDescription('Delete a referral code')
  .addStringOption((option) => option.setName('service').setDescription('Service name to delete referral code for. This must be provided.').setRequired(true));

export const execute: SlashCommandHandler = async (interaction) => {
  const userId = interaction.user.id;
  const guildId = interaction.guildId!;
  const service = interaction.options.getString('service', true);
  setSpanAttributes({ 'bot.referral.service': service });

  logger.info(`[referral-delete]: Deleting referral for service ${service} for user ${userId}`);

  const op = await Result.safe(
    deleteReferralCode({
      service,
      userId,
      guildId,
    })
  );

  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-referral-delete-failed');
    setSpanAttributes({ 'bot.referral.success': false, 'bot.referral.reason': 'delete-failed' });
    logger.error('[referral-delete]: Error while deleting referral code', op.unwrapErr());
    await interaction.reply({ content: 'Failed to delete referral code. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  const result = op.unwrap();
  if (result.count === 0) {
    logger.info(`[referral-delete]: No referral found for service ${service} for user ${userId}`);
    await interaction.reply({
      content: `Cannot find referral code for service "${service}". Please check the service name and try again.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  setSpanAttributes({ 'bot.referral.success': true });
  logger.info(`[referral-delete]: Successfully deleted referral for service ${service}`);
  await interaction.reply(`Referral code for service "${service}" has been deleted.`);
};

const command: Subcommand = {
  data,
  execute,
  autocomplete,
};

export default command;
