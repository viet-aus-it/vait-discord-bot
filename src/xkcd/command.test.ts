import { ApplicationCommandOptionType, InteractionContextType } from 'discord.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import { xkcdComic } from '../../test/mocks/msw/xkcd-handlers';
import { slashCommands as commands } from '../commands';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError } from '../shared/telemetry/tracer';
import command, { xkcd } from './command';
import { fetchComic } from './fetch-comic';

vi.mock('./fetch-comic', { spy: true });
vi.mock('../shared/telemetry/tracer', { spy: true });

describe('xkcd', () => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-07-10T00:00:00Z'));
    vi.spyOn(logger, 'info').mockImplementation(() => logger);
    vi.spyOn(logger, 'error').mockImplementation(() => logger);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it('registers the guild-only command with an optional integer option starting at one', () => {
    expect(commands.find(({ data }) => data.name === 'xkcd')).toBe(command);
    const definition = command.data.toJSON();
    expect(definition.contexts).toEqual([InteractionContextType.Guild]);
    expect(definition.options).toEqual([
      expect.objectContaining({ name: 'number', type: ApplicationCommandOptionType.Integer, required: false, min_value: 1 }),
    ]);
  });

  chatInputCommandInteractionTest('defers before retrieval and publishes a complete embed', async ({ interaction }) => {
    interaction.options.getInteger.mockReturnValue(42);

    await xkcd(interaction);

    expect(interaction.deferReply).toHaveBeenCalledExactlyOnceWith();
    expect(interaction.deferReply).toHaveBeenCalledBefore(vi.mocked(fetchComic));
    expect(fetchComic).toHaveBeenCalledExactlyOnceWith(42);
    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith({
      embeds: [
        expect.objectContaining({
          data: {
            title: '#42: A comic',
            url: 'https://xkcd.com/42/',
            description: xkcdComic.alt,
            image: { url: xkcdComic.img },
            color: 0xffa45b,
            footer: { text: 'XKCD • Published 2006-01-03' },
          },
        }),
      ],
    });
    expect(interaction.followUp).not.toHaveBeenCalled();
    expect(interaction.deleteReply).not.toHaveBeenCalled();
  });

  chatInputCommandInteractionTest('truncates oversized text and keeps mention text inside the embed', async ({ interaction }) => {
    vi.mocked(fetchComic).mockResolvedValue({
      num: 42,
      img: xkcdComic.img,
      published: '2006-01-03',
      title: 'a'.repeat(249) + '😀'.repeat(8),
      alt: '@everyone ' + 'x'.repeat(5000),
    });
    interaction.options.getInteger.mockReturnValue(null);

    await xkcd(interaction);

    expect(fetchComic).toHaveBeenCalledExactlyOnceWith(null);
    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith({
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

  chatInputCommandInteractionTest.for([
    { requested: 404, message: 'XKCD #404 does not exist.' },
    { requested: 42, message: "I couldn't find XKCD #42." },
    { requested: null, message: 'I couldn’t load an XKCD comic. Try again shortly.' },
  ])('edits the public reply for a missing comic ($requested) without recording a span error', async ({ requested, message }, { interaction }) => {
    vi.mocked(fetchComic).mockResolvedValue(undefined);
    interaction.options.getInteger.mockReturnValue(requested);

    await xkcd(interaction);

    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith(message);
    expect(recordSpanError).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledOnce();
    expect(interaction.followUp).not.toHaveBeenCalled();
  });

  chatInputCommandInteractionTest.for([
    { name: 'Error', message: 'I couldn’t load an XKCD comic. Try again shortly.' },
    { name: 'TimeoutError', message: 'XKCD took too long to respond. Try again shortly.' },
  ])('edits the public reply for $name', async ({ name, message }, { interaction }) => {
    const error = new Error('XKCD request failed');
    error.name = name;
    vi.mocked(fetchComic).mockRejectedValue(error);
    interaction.options.getInteger.mockReturnValue(null);

    await xkcd(interaction);

    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith(message);
    expect(recordSpanError).toHaveBeenCalledExactlyOnceWith(error, 'err-xkcd-fetch-failed');
    expect(logger.error).toHaveBeenCalledOnce();
    expect(interaction.followUp).not.toHaveBeenCalled();
  });
});
