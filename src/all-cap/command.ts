import { InteractionContextType, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { fetchLastMessageBeforeId } from '../shared/discord/message-fetcher';
import type { SlashCommand, SlashCommandHandler } from '../shared/discord/slash-command';
import { isBlank } from '../shared/lib/is-blank';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';

const data = new SlashCommandBuilder()
  .setName('allcap')
  .setDescription('Make your text L O O K S  L I K E  T H I S')
  .addStringOption((option) => option.setName('sentence').setDescription('Sentence to All cap'))
  .setContexts(InteractionContextType.Guild);

const generateAllCapText = (message: string) => message.trim().toUpperCase().split('').join(' ');

export const allCapExpandText: SlashCommandHandler = async (interaction) => {
  const content = interaction.options.getString('sentence');

  if (content && !isBlank(content)) {
    logger.info(`[allcap]: Received message: ${content}`);
    const reply = generateAllCapText(content);
    setSpanAttributes({ 'bot.allcap.success': true });
    await interaction.reply(reply);
    return;
  }

  // If /allcap is detected but content is blank, fetch the latest message in channel
  const fetchedMessage = await Result.safe(fetchLastMessageBeforeId(interaction.channel, interaction.id));

  // If it's still blank at this point, then exit
  if (fetchedMessage.isErr()) {
    recordSpanError(fetchedMessage.unwrapErr(), 'err-fetch-message-failed');
    setSpanAttributes({ 'bot.allcap.success': false, 'bot.allcap.reason': 'fetch-message' });
    logger.error('[allcap]: Cannot fetch message to allcap', fetchedMessage.unwrapErr());
    await interaction.reply({ content: 'Cannot fetch latest message. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  const fetchedContent = fetchedMessage.unwrap().content;
  if (isBlank(fetchedContent)) {
    setSpanAttributes({ 'bot.allcap.success': false, 'bot.allcap.reason': 'blank' });
    logger.warn('[allcap]: Cannot find non-blank message to allcap');
    await interaction.reply({ content: 'Cannot fetch latest message. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  logger.info(`[allcap]: Fetched message: ${fetchedContent}`);
  const reply = generateAllCapText(fetchedContent);
  setSpanAttributes({ 'bot.allcap.success': true });
  await interaction.reply(reply);
};

const command: SlashCommand = {
  data,
  execute: allCapExpandText,
};

export default command;
