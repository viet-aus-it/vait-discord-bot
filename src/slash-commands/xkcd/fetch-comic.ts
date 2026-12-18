import wretch from 'wretch';
import { z } from 'zod';

import { getRandomIntInclusive } from '../../shared/lib/random';

export const XKCD_URL = 'https://xkcd.com/';
export const MISSING_COMIC = 404;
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

type Comic = z.output<typeof comicSchema>;

let latestComic: { number: number; expiresAt: number } | undefined;

const xkcdApi = wretch(XKCD_URL).customError((error) => {
  error.message = `XKCD returned HTTP ${error.status} for ${error.url}`;
  return error;
});

const fetchComicResponse = (number?: number) => {
  const path = number === undefined ? 'info.0.json' : `${number}/info.0.json`;
  const request = xkcdApi.options({ signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }).get(path);

  return number === undefined ? request.res() : request.notFound(({ response }) => response).res();
};

const getLatestNumber = async () => {
  if (latestComic && Date.now() < latestComic.expiresAt) return latestComic.number;

  const response = await fetchComicResponse();
  const { num } = latestComicSchema.parse(await response.json());
  latestComic = { number: num, expiresAt: Date.now() + LATEST_CACHE_TTL_MS };

  return num;
};

const randomComicNumber = (latest: number) => {
  const pick = getRandomIntInclusive(1, latest >= MISSING_COMIC ? latest - 1 : latest);

  return pick >= MISSING_COMIC ? pick + 1 : pick;
};

// undefined means "no such comic", a normal outcome; anything thrown is a real failure.
export const fetchComic = async (requested: number | null): Promise<Comic | undefined> => {
  if (requested !== null && (!comicNumber.safeParse(requested).success || requested === MISSING_COMIC)) return undefined;

  const number = requested ?? randomComicNumber(await getLatestNumber());
  const response = await fetchComicResponse(number);

  if (response.status === 404) return undefined;

  const comic = comicSchema.parse(await response.json());
  if (comic.num !== number) throw new Error(`XKCD returned comic #${comic.num} for #${number}`);

  return comic;
};
