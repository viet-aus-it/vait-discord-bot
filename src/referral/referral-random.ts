import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { getRandomIntInclusive } from '../shared/lib/random';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { autocomplete } from './referral-autocomplete';
import { getAllReferralCodesForService } from './utils';

export { autocomplete };

export const data = new SlashCommandSubcommandBuilder()
  .setName('random')
  .setDescription('randomly get a code/link for a service')
  .addStringOption((option) =>
    option.setName('service').setDescription('service to refer(type more than 3 characters to see suggestion)').setRequired(true).setAutocomplete(true)
  );

export const execute: SlashCommandHandler = async (interaction) => {
  const service = interaction.options.getString('service', true)?.trim().toLowerCase() ?? '';
  const { guildId } = interaction;
  if (!guildId) {
    await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
    return;
  }

  const op = await Result.safe(getAllReferralCodesForService({ guildId, service }));
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-referral-random-failed');
    setSpanAttributes({ 'bot.referral.success': false, 'bot.referral.reason': 'list-random' });
    logger.error(`[referral-random]: Error getting referral codes for ${service} service`, op.unwrapErr());
    await interaction.reply({ content: `Error getting referral codes for ${service} service. Please try again later.`, flags: MessageFlags.Ephemeral });
    return;
  }

  const referrals = op.unwrap();
  setSpanAttributes({ 'bot.referral.service': service, 'bot.referral.count': referrals.length });
  if (referrals.length === 0) {
    logger.info(`[referral-random]: There is no code for ${service} service in the system.`);
    await interaction.reply({ content: `There is no code for ${service} service in the system.`, flags: MessageFlags.Ephemeral });
    return;
  }

  setSpanAttributes({ 'bot.referral.success': true });
  const referral = referrals[getRandomIntInclusive(0, referrals.length - 1)];
  logger.info(`[referral-random]: Found referral code for ${service}, code: ${referral.code}, by user ${referral.userId}`);

  let displayName = referral.userId;
  const member = await interaction.guild?.members.fetch(referral.userId);
  if (member) {
    logger.info(`[referral-random]: Found member ${member.displayName} from userId ${referral.userId}`);
    displayName = member.displayName;
  }

  await interaction.reply(`Service ${service}: ${referral.code} added by user ${displayName}`);
};

const command: Subcommand = {
  data,
  execute,
  autocomplete,
};

export default command;
