import { HttpResponse, http } from 'msw/http';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { server } from '../../../test/mocks/msw/server';
import { xkcdComic as comic } from '../../../test/mocks/msw/xkcd-handlers';
import { disconnectDb } from '../../clients/db';
import { XKCD_URL, XkcdError } from './fetch-comic';

const LATEST_URL = `${XKCD_URL}info.0.json`;
const COMIC_URL = `${XKCD_URL}:number/info.0.json`;
const FIXED_DATE = Date.parse('2026-07-10T00:00:00Z');
const HOUR_MS = 60 * 60 * 1000;

describe('fetch-comic', () => {
  let fetchComic: typeof import('./fetch-comic').fetchComic;
  let random: typeof import('../../utils/random');

  beforeEach(async () => {
    vi.setSystemTime(FIXED_DATE);
    vi.resetModules();
    ({ fetchComic } = await import('./fetch-comic'));
    random = await import('../../utils/random');
  });

  // Close the original test pool before shared teardown imports the reset module.
  afterAll(disconnectDb);

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('fetches a specific comic and normalises its date without requesting the latest number', async () => {
    const latest = vi.fn(() => HttpResponse.error());
    server.use(http.get(LATEST_URL, latest));
    await expect(fetchComic(42)).resolves.toEqual({
      num: 42,
      title: comic.title,
      alt: comic.alt,
      img: comic.img,
      published: '2006-01-03',
    });
    expect(latest).not.toHaveBeenCalled();
  });

  it.for([
    { latest: 500, pick: 1, upper: 499, selected: 1 },
    { latest: 500, pick: 499, upper: 499, selected: 500 },
    { latest: 500, pick: 403, upper: 499, selected: 403 },
    { latest: 500, pick: 404, upper: 499, selected: 405 },
    { latest: 1, pick: 1, upper: 1, selected: 1 },
  ])('picks comic $selected from the range ending at $latest', async ({ latest, pick, upper, selected }) => {
    const choose = vi.spyOn(random, 'getRandomIntInclusive').mockReturnValue(pick);
    const requested = vi.fn();
    server.use(
      http.get(LATEST_URL, () => HttpResponse.json({ num: latest })),
      http.get(COMIC_URL, ({ params }) => {
        requested(Number(params.number));
        return HttpResponse.json({ ...comic, num: Number(params.number) });
      })
    );
    const result = await fetchComic(null);

    expect(choose).toHaveBeenCalledExactlyOnceWith(1, upper);
    expect(requested).toHaveBeenCalledExactlyOnceWith(selected);
    expect(result.num).toBe(selected);
  });

  it('rejects with a not-found error after a single random comic request returns 404', async () => {
    const choose = vi.spyOn(random, 'getRandomIntInclusive').mockReturnValue(8);
    const requested = vi.fn(() => new HttpResponse(null, { status: 404 }));
    server.use(http.get(COMIC_URL, requested));

    await expect(fetchComic(null)).rejects.toMatchObject({ name: 'XkcdError', kind: 'NotFound', message: "I couldn't find XKCD #8." });
    expect(choose).toHaveBeenCalledExactlyOnceWith(1, 499);
    expect(requested).toHaveBeenCalledOnce();
  });

  it.for([
    { number: -1, kind: 'InvalidNumber', message: 'Enter a whole comic number of 1 or higher.' },
    { number: 0, kind: 'InvalidNumber', message: 'Enter a whole comic number of 1 or higher.' },
    { number: 1.5, kind: 'InvalidNumber', message: 'Enter a whole comic number of 1 or higher.' },
    { number: 404, kind: 'NotFound', message: 'XKCD #404 does not exist.' },
  ])('rejects comic $number without making an HTTP request', async ({ number, kind, message }) => {
    const requested = vi.fn(() => HttpResponse.error());
    server.use(http.get(LATEST_URL, requested), http.get(COMIC_URL, requested));

    await expect(fetchComic(number)).rejects.toThrow(expect.objectContaining({ name: 'XkcdError', kind, message }));
    expect(requested).not.toHaveBeenCalled();
  });

  it('rejects with a not-found error for a nonexistent specific comic', async () => {
    server.use(http.get(COMIC_URL, () => new HttpResponse(null, { status: 404 })));

    await expect(fetchComic(42)).rejects.toThrow(new XkcdError('NotFound', "I couldn't find XKCD #42."));
  });

  it('fetches a specific comic newer than the cached random range', async () => {
    const latest = vi.fn(() => HttpResponse.json({ num: 500 }));
    server.use(http.get(LATEST_URL, latest));
    vi.spyOn(random, 'getRandomIntInclusive').mockReturnValue(1);

    await expect(fetchComic(null)).resolves.toMatchObject({ num: 1 });
    await expect(fetchComic(501)).resolves.toMatchObject({ num: 501 });
    expect(latest).toHaveBeenCalledOnce();
  });

  it('reuses the latest number for random picks until the one-hour boundary', async () => {
    const latest = vi.fn().mockReturnValueOnce(500).mockReturnValue(501);
    server.use(http.get(LATEST_URL, () => HttpResponse.json({ num: latest() })));
    vi.spyOn(random, 'getRandomIntInclusive').mockImplementation((_min, max) => max);

    await expect(fetchComic(null)).resolves.toMatchObject({ num: 500 });
    vi.setSystemTime(FIXED_DATE + HOUR_MS - 1);
    await expect(fetchComic(null)).resolves.toMatchObject({ num: 500 });
    expect(latest).toHaveBeenCalledOnce();

    vi.setSystemTime(FIXED_DATE + HOUR_MS);
    await expect(fetchComic(null)).resolves.toMatchObject({ num: 501 });
    expect(latest).toHaveBeenCalledTimes(2);
  });

  it.for([
    { url: LATEST_URL, response: () => HttpResponse.error(), error: /fetch/i },
    {
      url: LATEST_URL,
      response: () => new HttpResponse(null, { status: 503 }),
      error: /HTTP 503/,
    },
    {
      url: LATEST_URL,
      response: () => HttpResponse.json({ num: '500' }),
      error: /num/,
    },
    {
      url: COMIC_URL,
      response: () => new HttpResponse(null, { status: 500 }),
      error: /HTTP 500/,
    },
    {
      url: COMIC_URL,
      response: () => HttpResponse.text('not JSON'),
      error: SyntaxError,
    },
    {
      url: COMIC_URL,
      response: () => HttpResponse.json(null),
      error: /expected object/i,
    },
    {
      url: COMIC_URL,
      response: () => HttpResponse.json({ ...comic, num: 42, img: 'not a URL' }),
      error: /img/,
    },
    {
      url: COMIC_URL,
      response: () => HttpResponse.json({ ...comic, num: 42, month: '2', day: '30' }),
      error: /Invalid comic publication date/,
    },
    {
      url: COMIC_URL,
      response: () => HttpResponse.json({ ...comic, num: 43 }),
      error: /returned comic #43 for #42/,
    },
  ])('rejects a failed or malformed response from $url', async ({ url, response, error }) => {
    server.use(http.get(url, response));
    await expect(fetchComic(url === LATEST_URL ? null : 42)).rejects.toThrow(error);
  });
});
