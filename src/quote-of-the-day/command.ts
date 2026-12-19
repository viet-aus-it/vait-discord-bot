import { EmbedBuilder, InteractionContextType, SlashCommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommand, SlashCommandHandler } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { fetchQuote } from './fetch-quote';

const data = new SlashCommandBuilder().setName('qotd').setDescription('Get Quote of the Day').setContexts(InteractionContextType.Guild);

export const getQuoteOfTheDay: SlashCommandHandler = async (interaction) => {
  await interaction.deferReply();

  logger.info(`[quote-of-the-day]: ${interaction.user.tag} is getting a quote of the day`);
  const quote = await Result.safe(fetchQuote());
  setSpanAttributes({ 'bot.quote.success': quote.isOk() });
  if (quote.isErr()) {
    recordSpanError(quote.unwrapErr(), 'err-quote-fetch-failed');
    setSpanAttributes({ 'bot.quote.success': false, 'bot.quote.reason': 'fetch' });
    logger.error('[quote-of-the-day]: Error getting quotes', quote.unwrapErr());
    // Deferred replies are public and cannot become ephemeral, so errors are edited in place.
    await interaction.editReply('Error getting quotes');
    return;
  }

  logger.info('[quote-of-the-day]: Quote received');
  const data = quote.unwrap();
  const embed = new EmbedBuilder({
    color: 0x0072a8,
    title: data.quote,
    description: `- ${data.author} -`,
    author: {
      name: 'Quote of the day',
    },
    footer: {
      text: 'Inspirational quotes provided by ZenQuotes API',
    },
  });

  logger.info('[quote-of-the-day]: Replying with quote');
  await interaction.editReply({ embeds: [embed] });
};

const command: SlashCommand = {
  data,
  execute: getQuoteOfTheDay,
};

export default command;
