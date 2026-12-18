import { InteractionContextType, SlashCommandBuilder } from 'discord.js';

import type { SlashCommand, SlashCommandHandler } from '../../shared/discord/slash-command';
import { isBlank } from '../../shared/lib/is-blank';
import { logger } from '../../shared/telemetry/logger';
import { randomInsultGenerator } from './insult-generator';

const data = new SlashCommandBuilder()
  .setName('insult')
  .setDescription('Generate an insult. If a target is provided, it will insult them directly.')
  .addStringOption((option) => option.setName('target').setDescription('The name to insult'))
  .setContexts(InteractionContextType.Guild);

export const insult: SlashCommandHandler = async (interaction) => {
  const target = interaction.options.getString('target');

  const insultText = randomInsultGenerator();

  if (target && !isBlank(target)) {
    logger.info(`[insult]: Received insult target: ${target}`);
    const replyText = `${target}, ${insultText.toLowerCase()}`;
    await interaction.reply(replyText);
    return;
  }

  logger.info('[insult]: Generating insult text');
  await interaction.reply(insultText);
};

const command: SlashCommand = {
  data,
  execute: insult,
};

export default command;
