import { InteractionContextType, SlashCommandBuilder } from 'discord.js';

import type { SlashCommand, SlashCommandHandler } from '../../shared/discord/slash-command';
import { getRandomIntInclusive } from '../../shared/lib/random';
import { logger } from '../../shared/telemetry/logger';

const data = new SlashCommandBuilder()
  .setName('8ball')
  .setDescription('Ask the magic 8ball a question')
  .addStringOption((option) => option.setName('question').setDescription('Question to ask the magic 8ball.').setRequired(true))
  .setContexts(InteractionContextType.Guild);

const REPLIES = [
  'Yes',
  'No',
  'Hell Yes',
  'Hell No',
  'Ye Nah',
  'Nah Ye',
  'Fk No',
  'Fk Ye',
  'Go for it',
  "Don't even think about it",
  'Are you even trying?',
  'Keep it up',
] as const;

const get8BallReply = () => REPLIES[getRandomIntInclusive(0, REPLIES.length - 1)];

export const ask8Ball: SlashCommandHandler = async (interaction) => {
  const question = interaction.options.getString('question', true);
  const reply = get8BallReply();
  logger.info(`[8ball]: Q: ${question} - A: ${reply}`);
  await interaction.reply(`Q: ${question}\nA: ${reply}`);
};

const command: SlashCommand = {
  data,
  execute: ask8Ball,
};

export default command;
