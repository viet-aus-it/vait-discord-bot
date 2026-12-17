import { SpanStatusCode, trace } from '@opentelemetry/api';
import type { Span } from '@opentelemetry/api';
import { ApplicationCommandOptionType, InteractionContextType } from 'discord.js';
import { delay } from 'msw';
import { HttpResponse, http } from 'msw/http';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import xkcd, { execute } from '.';
import { commands } from '..';
import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { server } from '../../../test/mocks/msw/server';
import * as random from '../../utils/random';

const LATEST_URL = 'https://xkcd.com/info.0.json';
const COMIC_URL = 'https://xkcd.com/:number/info.0.json';
const HOUR_MS = 60 * 60 * 1000;
const FETCH_ERROR_MESSAGE = 'I couldn’t load an XKCD comic. Try again shortly.';
const comic = {
  title: 'A comic',
  alt: 'The original alt text.',
  img: 'https://imgs.xkcd.com/comics/example.png',
  year: '2006',
  month: '1',
  day: '3',
};

let now = Date.now();

beforeEach(() => {
  now += 2 * HOUR_MS;
  vi.setSystemTime(now);
  server.use(
    http.get(LATEST_URL, () => HttpResponse.json({ num: 500 })),
    http.get(COMIC_URL, ({ params }) => HttpResponse.json({ ...comic, num: Number(params.number) }))
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('registers the guild-only command with an optional integer option starting at one', () => {
  expect(commands.find(({ data }) => data.name === 'xkcd')).toBe(xkcd);
  const definition = xkcd.data.toJSON();
  expect(definition.contexts).toEqual([InteractionContextType.Guild]);
  expect(definition.options).toEqual([expect.objectContaining({ name: 'number', type: ApplicationCommandOptionType.Integer, required: false, min_value: 1 })]);
});

chatInputCommandInteractionTest('defers before fetching and publishes a complete embed for a specific comic', async ({ interaction }) => {
  const span = mockDeep<Span>();
  vi.spyOn(trace, 'getActiveSpan').mockReturnValue(span);
  const deferredAtRequest = vi.fn();
  server.use(
    http.get(LATEST_URL, () => {
      deferredAtRequest(interaction.deferReply.mock.calls.length);
      return HttpResponse.json({ num: 500 });
    })
  );
  interaction.options.getInteger.mockReturnValue(42);

  await execute(interaction);

  expect(deferredAtRequest).toHaveBeenCalledExactlyOnceWith(1);
  expect(interaction.deferReply).toHaveBeenCalledExactlyOnceWith();
  expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith({
    embeds: [
      expect.objectContaining({
        data: {
          title: '#42: A comic',
          url: 'https://xkcd.com/42/',
          description: comic.alt,
          image: { url: comic.img },
          color: 0xffa45b,
          footer: { text: 'XKCD • Published 2006-01-03' },
        },
      }),
    ],
    allowedMentions: { parse: [] },
  });
  expect(interaction.deferReply).toHaveBeenCalledBefore(interaction.editReply);
  expect(interaction.followUp).not.toHaveBeenCalled();
  expect(interaction.deleteReply).not.toHaveBeenCalled();
  expect(span.setAttributes).toHaveBeenCalledWith({ 'bot.xkcd.mode': 'specific', 'bot.xkcd.requested_number': 42 });
  expect(span.setAttributes).toHaveBeenCalledWith({ 'bot.xkcd.success': true, 'bot.xkcd.comic_number': 42 });
});

chatInputCommandInteractionTest.for([
  { latest: 500, pick: 1, upper: 499, selected: 1 },
  { latest: 500, pick: 499, upper: 499, selected: 500 },
  { latest: 500, pick: 403, upper: 499, selected: 403 },
  { latest: 500, pick: 404, upper: 499, selected: 405 },
  { latest: 1, pick: 1, upper: 1, selected: 1 },
])('picks comic $selected from the range ending at $latest', async ({ latest, pick, upper, selected }, { interaction }) => {
  const choose = vi.spyOn(random, 'getRandomIntInclusive').mockReturnValue(pick);
  const requested = vi.fn();
  server.use(
    http.get(LATEST_URL, () => HttpResponse.json({ num: latest })),
    http.get(COMIC_URL, ({ params }) => {
      requested(Number(params.number));
      return HttpResponse.json({ ...comic, num: Number(params.number) });
    })
  );
  interaction.options.getInteger.mockReturnValue(null);

  await execute(interaction);

  expect(choose).toHaveBeenCalledExactlyOnceWith(1, upper);
  expect(requested).toHaveBeenCalledExactlyOnceWith(selected);
  expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith({
    embeds: [expect.objectContaining({ data: expect.objectContaining({ url: `https://xkcd.com/${selected}/` }) })],
    allowedMentions: { parse: [] },
  });
});

chatInputCommandInteractionTest.for([true, false])('tries at most three random selections after 404s, final success: %s', async (found, { interaction }) => {
  const choose = vi.spyOn(random, 'getRandomIntInclusive').mockReturnValueOnce(8).mockReturnValueOnce(9).mockReturnValue(10);
  const requested = vi.fn();
  server.use(
    http.get(COMIC_URL, ({ params }) => {
      const num = Number(params.number);
      requested(num);
      return found && num === 10 ? HttpResponse.json({ ...comic, num }) : new HttpResponse(null, { status: 404 });
    })
  );
  interaction.options.getInteger.mockReturnValue(null);

  await execute(interaction);

  expect(choose).toHaveBeenCalledTimes(3);
  expect(requested.mock.calls).toEqual([[8], [9], [10]]);
  if (found) {
    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith({
      embeds: [expect.objectContaining({ data: expect.objectContaining({ url: 'https://xkcd.com/10/' }) })],
      allowedMentions: { parse: [] },
    });
  } else {
    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith(FETCH_ERROR_MESSAGE);
    expect(interaction.followUp).not.toHaveBeenCalled();
  }
});

chatInputCommandInteractionTest.for([
  { number: -1, message: 'Enter a whole comic number of 1 or higher.' },
  { number: 0, message: 'Enter a whole comic number of 1 or higher.' },
  { number: 1.5, message: 'Enter a whole comic number of 1 or higher.' },
  { number: 404, message: 'XKCD #404 does not exist.' },
  { number: 501, message: 'The latest available XKCD comic is #500.' },
  { number: 42, message: "I couldn't find XKCD #42." },
])('returns a public error for unavailable comic $number', async ({ number, message }, { interaction }) => {
  const requested = vi.fn();
  server.use(
    http.get(COMIC_URL, () => {
      requested();
      return new HttpResponse(null, { status: 404 });
    })
  );
  interaction.options.getInteger.mockReturnValue(number);

  await execute(interaction);

  expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith(message);
  expect(interaction.followUp).not.toHaveBeenCalled();
  expect(requested).toHaveBeenCalledTimes(number === 42 ? 1 : 0);
});

chatInputCommandInteractionTest('reuses the latest number and refreshes it at the one-hour boundary', async ({ interaction }) => {
  const latest = vi.fn().mockReturnValueOnce(500).mockReturnValue(501);
  server.use(http.get(LATEST_URL, () => HttpResponse.json({ num: latest() })));
  interaction.options.getInteger.mockReturnValue(500);

  await execute(interaction);
  vi.setSystemTime(now + HOUR_MS - 1);
  await execute(interaction);
  expect(latest).toHaveBeenCalledOnce();
  vi.setSystemTime(now + HOUR_MS);
  interaction.options.getInteger.mockReturnValue(501);
  await execute(interaction);

  expect(latest).toHaveBeenCalledTimes(2);
  expect(interaction.editReply).toHaveBeenCalledTimes(3);
  expect(interaction.editReply.mock.calls).toEqual(
    [500, 500, 501].map((number) => [
      {
        embeds: [expect.objectContaining({ data: expect.objectContaining({ url: `https://xkcd.com/${number}/` }) })],
        allowedMentions: { parse: [] },
      },
    ])
  );
});

chatInputCommandInteractionTest.for([
  { url: LATEST_URL, response: () => HttpResponse.error() },
  { url: LATEST_URL, response: () => new HttpResponse(null, { status: 503 }) },
  { url: LATEST_URL, response: () => HttpResponse.json({ num: '500' }) },
  { url: COMIC_URL, response: () => new HttpResponse(null, { status: 500 }) },
  { url: COMIC_URL, response: () => HttpResponse.text('not JSON') },
  { url: COMIC_URL, response: () => HttpResponse.json({ ...comic, num: 42, img: 'not a URL' }) },
  { url: COMIC_URL, response: () => HttpResponse.json({ ...comic, num: 42, month: '2', day: '30' }) },
  { url: COMIC_URL, response: () => HttpResponse.json({ ...comic, num: 43 }) },
])('handles failed or malformed responses from $url', async ({ url, response }, { interaction }) => {
  const span = mockDeep<Span>();
  vi.spyOn(trace, 'getActiveSpan').mockReturnValue(span);
  server.use(http.get(url, response));
  interaction.options.getInteger.mockReturnValue(42);

  await execute(interaction);

  expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith(FETCH_ERROR_MESSAGE);
  expect(interaction.followUp).not.toHaveBeenCalled();
  expect(span.setAttributes).toHaveBeenCalledWith({ 'bot.xkcd.success': false });
  expect(span.setStatus).toHaveBeenCalledWith(expect.objectContaining({ code: SpanStatusCode.ERROR }));
  expect(span.setAttribute).toHaveBeenCalledWith('error.type', 'err-xkcd-fetch-failed');
});

chatInputCommandInteractionTest('aborts a slow request and returns a public timeout error', { timeout: 10_000 }, async ({ interaction }) => {
  const timeout = vi.spyOn(AbortSignal, 'timeout');
  server.use(
    http.get(LATEST_URL, async () => {
      await delay(5500);
      return HttpResponse.json({ num: 500 });
    })
  );
  interaction.options.getInteger.mockReturnValue(null);

  await execute(interaction);

  expect(timeout).toHaveBeenCalledExactlyOnceWith(5000);
  expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith('XKCD took too long to respond. Try again shortly.');
  expect(interaction.followUp).not.toHaveBeenCalled();
});

chatInputCommandInteractionTest('truncates oversized text safely and disables mentions', async ({ interaction }) => {
  server.use(
    http.get(COMIC_URL, () => HttpResponse.json({ ...comic, num: 42, title: 'a'.repeat(249) + '😀'.repeat(8), alt: '@everyone ' + 'x'.repeat(5000) }))
  );
  interaction.options.getInteger.mockReturnValue(42);

  await execute(interaction);

  expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith({
    allowedMentions: { parse: [] },
    embeds: [
      expect.objectContaining({
        data: expect.objectContaining({
          title: '#42: ' + 'a'.repeat(249) + '…',
          description: '@everyone ' + 'x'.repeat(4085) + '…',
        }),
      }),
    ],
  });
});
