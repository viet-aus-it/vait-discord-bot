import { delay } from 'msw';
import { HttpResponse, http } from 'msw/http';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { server } from '../../../test/mocks/msw/server';
import { xkcdComic as comic } from '../../../test/mocks/msw/xkcd-handlers';
import * as random from '../../utils/random';
import { fetchComic, XKCD_URL } from './fetch-comic';

const LATEST_URL = `${XKCD_URL}info.0.json`;
const COMIC_URL = `${XKCD_URL}:number/info.0.json`;
const FIXED_DATE = Date.parse('2026-07-10T00:00:00Z');
const HOUR_MS = 60 * 60 * 1000;

let testDate = FIXED_DATE - 2 * HOUR_MS;

beforeEach(() => {
  testDate += 2 * HOUR_MS;
  vi.setSystemTime(testDate);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('fetches a specific comic and normalises its publication date', async () => {
  await expect(fetchComic(42)).resolves.toEqual({
    comic: { num: 42, title: comic.title, alt: comic.alt, img: comic.img, published: '2006-01-03' },
  });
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
  expect(result.comic?.num).toBe(selected);
});

it.for([true, false])('tries at most three random selections after 404s, final success: %s', async (found) => {
  const choose = vi.spyOn(random, 'getRandomIntInclusive').mockReturnValueOnce(8).mockReturnValueOnce(9).mockReturnValue(10);
  const requested = vi.fn();
  server.use(
    http.get(COMIC_URL, ({ params }) => {
      const num = Number(params.number);
      requested(num);
      return found && num === 10 ? HttpResponse.json({ ...comic, num }) : new HttpResponse(null, { status: 404 });
    })
  );
  if (found) {
    await expect(fetchComic(null)).resolves.toMatchObject({ comic: { num: 10 } });
  } else {
    await expect(fetchComic(null)).rejects.toThrow('HTTP 404 on all 3 attempts');
  }

  expect(choose).toHaveBeenCalledTimes(3);
  expect(requested.mock.calls).toEqual([[8], [9], [10]]);
});

it.for([
  { number: -1, message: 'Enter a whole comic number of 1 or higher.' },
  { number: 0, message: 'Enter a whole comic number of 1 or higher.' },
  { number: 1.5, message: 'Enter a whole comic number of 1 or higher.' },
  { number: 404, message: 'XKCD #404 does not exist.' },
  { number: 501, message: 'The latest available XKCD comic is #500.' },
  { number: 42, message: "I couldn't find XKCD #42." },
])('returns a friendly error for unavailable comic $number', async ({ number, message }) => {
  const requested = vi.fn();
  server.use(
    http.get(COMIC_URL, () => {
      requested();
      return new HttpResponse(null, { status: 404 });
    })
  );
  await expect(fetchComic(number)).resolves.toEqual({ error: message });
  expect(requested).toHaveBeenCalledTimes(number === 42 ? 1 : 0);
});

it('reuses the latest number and refreshes it at the one-hour boundary', async () => {
  const latest = vi.fn().mockReturnValueOnce(500).mockReturnValue(501);
  server.use(http.get(LATEST_URL, () => HttpResponse.json({ num: latest() })));

  await expect(fetchComic(500)).resolves.toMatchObject({ comic: { num: 500 } });
  vi.setSystemTime(testDate + HOUR_MS - 1);
  await expect(fetchComic(500)).resolves.toMatchObject({ comic: { num: 500 } });
  expect(latest).toHaveBeenCalledOnce();

  vi.setSystemTime(testDate + HOUR_MS);
  await expect(fetchComic(501)).resolves.toMatchObject({ comic: { num: 501 } });
  expect(latest).toHaveBeenCalledTimes(2);
});

it.for([
  { url: LATEST_URL, response: () => HttpResponse.error(), error: /fetch/i },
  { url: LATEST_URL, response: () => new HttpResponse(null, { status: 503 }), error: /HTTP 503/ },
  { url: LATEST_URL, response: () => HttpResponse.json({ num: '500' }), error: /num/ },
  { url: COMIC_URL, response: () => new HttpResponse(null, { status: 500 }), error: /HTTP 500/ },
  { url: COMIC_URL, response: () => HttpResponse.text('not JSON'), error: SyntaxError },
  { url: COMIC_URL, response: () => HttpResponse.json(null), error: /expected object/i },
  { url: COMIC_URL, response: () => HttpResponse.json({ ...comic, num: 42, img: 'not a URL' }), error: /img/ },
  { url: COMIC_URL, response: () => HttpResponse.json({ ...comic, num: 42, month: '2', day: '30' }), error: /Invalid comic publication date/ },
  { url: COMIC_URL, response: () => HttpResponse.json({ ...comic, num: 43 }), error: /returned comic #43 for #42/ },
])('rejects a failed or malformed response from $url', async ({ url, response, error }) => {
  server.use(http.get(url, response));
  await expect(fetchComic(42)).rejects.toThrow(error);
});

it('aborts a slow request after five seconds', { timeout: 10_000 }, async () => {
  const timeout = vi.spyOn(AbortSignal, 'timeout');
  server.use(
    http.get(LATEST_URL, async () => {
      await delay(5500);
      return HttpResponse.json({ num: 500 });
    })
  );

  await expect(fetchComic(null)).rejects.toMatchObject({ name: 'TimeoutError' });
  expect(timeout).toHaveBeenCalledExactlyOnceWith(5000);
});
