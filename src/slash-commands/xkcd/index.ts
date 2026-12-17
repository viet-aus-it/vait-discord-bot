import { EmbedBuilder, InteractionContextType, SlashCommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';
import { z } from 'zod';

import { logger } from '../../utils/logger';
import { getRandomIntInclusive } from '../../utils/random';
import { recordSpanError, setSpanAttributes } from '../../utils/tracer';
import type { SlashCommand, SlashCommandHandler } from '../builder';

const XKCD_URL = 'https://xkcd.com/';
const MISSING_COMIC = 404;
const RANDOM_ATTEMPTS = 3;
const LATEST_CACHE_TTL_MS = 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 5000;

const comicNumber = z.int().positive();
const latestComicSchema = z.object({ num: comicNumber });
const comicSchema = latestComicSchema
  .extend({
    title: z.string().min(1),
    alt: z.string(),
    img: z.url({ protocol: /^https$/ }),
    year: z.string().regex(/^\d{4}$/),
    month: z.string().regex(/^\d{1,2}$/),
    day: z.string().regex(/^\d{1,2}$/),
  })
  .transform(({ year, month, day, ...comic }) => ({
    ...comic,
    published: `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`,
  }))
  .refine(({ published }) => z.iso.date().safeParse(published).success, {
    message: 'Invalid comic publication date',
  });

let latestComic: { number: number; expiresAt: number } | undefined;

const data = new SlashCommandBuilder()
  .setName('xkcd')
  .setDescription('Share a random or specific XKCD comic')
  .setContexts(InteractionContextType.Guild)
  .addIntegerOption((option) => option.setName('number').setDescription('Comic number').setMinValue(1));

async function fetchComicResponse(number?: number) {
  const url = number === undefined ? `${XKCD_URL}info.0.json` : `${XKCD_URL}${number}/info.0.json`;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok && !(number !== undefined && response.status === 404)) {
    throw new Error(`XKCD returned HTTP ${response.status} for ${url}`);
  }
  return response;
}

async function getLatestNumber() {
  if (latestComic && Date.now() < latestComic.expiresAt) return latestComic.number;
  const response = await fetchComicResponse();
  const { num } = latestComicSchema.parse(await response.json());
  latestComic = { number: num, expiresAt: Date.now() + LATEST_CACHE_TTL_MS };
  return num;
}

function randomComicNumber(latest: number) {
  const pick = getRandomIntInclusive(1, latest >= MISSING_COMIC ? latest - 1 : latest);
  return pick >= MISSING_COMIC ? pick + 1 : pick;
}

async function getComic(requested: number | null) {
  if (requested !== null && !comicNumber.safeParse(requested).success) {
    return { error: 'Enter a whole comic number of 1 or higher.' };
  }
  if (requested === MISSING_COMIC) return { error: 'XKCD #404 does not exist.' };

  const latest = await getLatestNumber();
  if (requested !== null && requested > latest) return { error: `The latest available XKCD comic is #${latest}.` };

  const attempts = requested === null ? RANDOM_ATTEMPTS : 1;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const number = requested ?? randomComicNumber(latest);
    const response = await fetchComicResponse(number);
    if (response.status === 404) continue;
    const comic = comicSchema.parse(await response.json());
    if (comic.num !== number) throw new Error(`XKCD returned comic #${comic.num} for #${number}`);
    return { comic };
  }

  if (requested !== null) return { error: `I couldn't find XKCD #${requested}.` };
  throw new Error(`Random XKCD selection returned HTTP 404 on all ${RANDOM_ATTEMPTS} attempts`);
}

function limitText(text: string, limit: number) {
  return text.length > limit ? `${text.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/u, '')}…` : text;
}

export const execute: SlashCommandHandler = async (interaction) => {
  await interaction.deferReply();
  const requested = interaction.options.getInteger('number');
  setSpanAttributes({
    'bot.xkcd.mode': requested === null ? 'random' : 'specific',
    'bot.xkcd.requested_number': requested ?? undefined,
  });

  const result = await Result.safe(getComic(requested));
  if (result.isErr()) {
    const error = result.unwrapErr();
    recordSpanError(error, 'err-xkcd-fetch-failed');
    setSpanAttributes({ 'bot.xkcd.success': false });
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

  const { comic, error } = result.unwrap();
  if (!comic) {
    setSpanAttributes({ 'bot.xkcd.success': false });
    await interaction.editReply(error);
    return;
  }

  const embed = new EmbedBuilder()
    .setTitle(limitText(`#${comic.num}: ${comic.title}`, 256))
    .setURL(`${XKCD_URL}${comic.num}/`)
    .setImage(comic.img)
    .setColor(0xffa45b)
    .setFooter({ text: `XKCD • Published ${comic.published}` });
  if (comic.alt) embed.setDescription(limitText(comic.alt, 4096));

  await interaction.editReply({
    embeds: [embed],
    allowedMentions: { parse: [] },
  });

  setSpanAttributes({
    'bot.xkcd.success': true,
    'bot.xkcd.comic_number': comic.num,
  });
};

export default { data, execute } satisfies SlashCommand;
