import wretch from 'wretch';
import { z } from 'zod';

import { getRandomIntInclusive } from '../../utils/random';

export const XKCD_URL = 'https://xkcd.com/';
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

const xkcdApi = wretch(XKCD_URL).customError((error) => {
  error.message = `XKCD returned HTTP ${error.status} for ${error.url}`;
  return error;
});

function fetchComicResponse(number?: number) {
  const path = number === undefined ? 'info.0.json' : `${number}/info.0.json`;
  const request = xkcdApi.options({ signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }).get(path);
  return number === undefined ? request.res() : request.notFound(({ response }) => response).res();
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

export async function fetchComic(requested: number | null) {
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
