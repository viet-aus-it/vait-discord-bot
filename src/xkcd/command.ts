import { EmbedBuilder, InteractionContextType, SlashCommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommand, SlashCommandHandler } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { fetchComic, MISSING_COMIC, XKCD_URL } from './fetch-comic';

const EMBED_TITLE_LIMIT = 256;
const EMBED_DESCRIPTION_LIMIT = 4096;
const EMBED_COLOUR = 0xffa45b;

const data = new SlashCommandBuilder()
  .setName('xkcd')
  .setDescription('Share a random or specific XKCD comic')
  .setContexts(InteractionContextType.Guild)
  .addIntegerOption((option) => option.setName('number').setDescription('Comic number').setMinValue(1));

const limitText = (text: string, limit: number) => {
  return text.length > limit ? `${text.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/u, '')}…` : text;
};

const missingComicMessage = (requested: number | null): string => {
  if (requested === MISSING_COMIC) return `XKCD #${MISSING_COMIC} does not exist.`;
  if (requested === null) return 'I couldn’t load an XKCD comic. Try again shortly.';
  return `I couldn't find XKCD #${requested}.`;
};

export const xkcd: SlashCommandHandler = async (interaction) => {
  await interaction.deferReply();

  const requested = interaction.options.getInteger('number');
  setSpanAttributes({
    'bot.xkcd.mode': requested === null ? 'random' : 'specific',
    'bot.xkcd.requested_number': requested ?? undefined,
  });

  const result = await Result.safe(fetchComic(requested));
  if (result.isErr()) {
    const error = result.unwrapErr();
    setSpanAttributes({ 'bot.xkcd.success': false, 'bot.xkcd.reason': 'fetch' });
    recordSpanError(error, 'err-xkcd-fetch-failed');
    logger.error('[xkcd]: Could not retrieve comic', {
      requested,
      error,
      stack: error.stack,
    });
    await interaction.editReply(
      error.name === 'TimeoutError' ? 'XKCD took too long to respond. Try again shortly.' : 'I couldn’t load an XKCD comic. Try again shortly.'
    );
    return;
  }

  const comic = result.unwrap();
  if (!comic) {
    setSpanAttributes({ 'bot.xkcd.success': false, 'bot.xkcd.reason': 'not-found' });
    logger.info('[xkcd]: Comic not available', { requested });
    await interaction.editReply(missingComicMessage(requested));
    return;
  }

  const embed = new EmbedBuilder()
    .setTitle(limitText(`#${comic.num}: ${comic.title}`, EMBED_TITLE_LIMIT))
    .setURL(`${XKCD_URL}${comic.num}/`)
    .setImage(comic.img)
    .setColor(EMBED_COLOUR)
    .setFooter({ text: `XKCD • Published ${comic.published}` });
  if (comic.alt) embed.setDescription(limitText(comic.alt, EMBED_DESCRIPTION_LIMIT));

  await interaction.editReply({
    embeds: [embed],
  });

  setSpanAttributes({
    'bot.xkcd.success': true,
    'bot.xkcd.comic_number': comic.num,
  });
};

const command: SlashCommand = {
  data,
  execute: xkcd,
};

export default command;
