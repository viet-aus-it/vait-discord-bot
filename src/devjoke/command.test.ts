import { InteractionContextType, type Message, MessageFlags } from 'discord.js';
import { HttpResponse, http } from 'msw/http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import { DEVJOKE_MOCK_URL, singleJoke } from '../../test/mocks/msw/devjoke-handlers';
import { server } from '../../test/mocks/msw/server';
import { slashCommands } from '../commands';
import { logger } from '../shared/telemetry/logger';
import * as tracer from '../shared/telemetry/tracer';
import command, { execute } from './command';

const twoPartJoke = {
  error: false,
  category: 'Programming',
  type: 'twopart',
  setup: 'Why do programmers prefer dark mode?',
  delivery: 'Because light attracts bugs.',
};

describe('devjoke', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('registers a guild-only command without options or elevated permissions', () => {
    expect(slashCommands.find(({ data }) => data.name === 'devjoke')).toBe(command);
    expect(command.data.toJSON()).toMatchObject({
      name: 'devjoke',
      description: 'Get a random programming joke.',
      contexts: [InteractionContextType.Guild],
      options: [],
      default_member_permissions: undefined,
    });
  });

  chatInputCommandInteractionTest('requests a safe programming joke and publishes a single joke in the original reply', async ({ interaction }) => {
    interaction.editReply.mockResolvedValueOnce(mockDeep<Message>());
    const requested = vi.fn();
    server.use(
      http.get(DEVJOKE_MOCK_URL, ({ params, request }) => {
        requested(params.category, new URL(request.url).search);
        return HttpResponse.json(singleJoke);
      })
    );

    await execute(interaction);

    expect(requested).toHaveBeenCalledExactlyOnceWith('Programming', '?safe-mode');
    expect(interaction.reply).toHaveBeenCalledExactlyOnceWith('Fetching a developer joke…');
    expect(interaction.reply).toHaveBeenCalledBefore(requested);
    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith({
      content: null,
      embeds: [expect.objectContaining({ data: { title: '💻 Developer Joke', description: singleJoke.joke, footer: { text: 'Powered by JokeAPI' } } })],
      allowedMentions: { parse: [] },
    });
    expect(interaction.deferReply).not.toHaveBeenCalled();
    expect(interaction.followUp).not.toHaveBeenCalled();
    expect(interaction.deleteReply).not.toHaveBeenCalled();
  });

  chatInputCommandInteractionTest.for([
    { joke: twoPartJoke, description: `${twoPartJoke.setup}\n\n||${twoPartJoke.delivery}||` },
    {
      joke: { ...twoPartJoke, setup: '> @everyone <@&123>', delivery: '| **oops** ||\n<@456> |' },
      description: '\\> @\u200beveryone <\u200b@\u200b&123\\>\n\n||\\| \\*\\*oops\\*\\* \\|\\| <\u200b@\u200b456\\> \\|||',
    },
  ])('publishes a two-part joke with a single punchline spoiler and mentions disabled', async ({ joke, description }, { interaction }) => {
    interaction.editReply.mockResolvedValueOnce(mockDeep<Message>());
    server.use(http.get(DEVJOKE_MOCK_URL, () => HttpResponse.json(joke)));

    await execute(interaction);

    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith({
      content: null,
      embeds: [expect.objectContaining({ data: expect.objectContaining({ description }) })],
      allowedMentions: { parse: [] },
    });
    expect(interaction.followUp).not.toHaveBeenCalled();
  });

  chatInputCommandInteractionTest.for([
    { name: 'an API error payload', response: () => HttpResponse.json({ error: true, code: 106, message: 'No matching joke found' }) },
    { name: 'an HTTP error', response: () => new HttpResponse(null, { status: 503 }) },
    { name: 'malformed JSON', response: () => HttpResponse.text('{') },
    { name: 'a missing punchline', response: () => HttpResponse.json({ ...twoPartJoke, delivery: '  ' }) },
    { name: 'the wrong category', response: () => HttpResponse.json({ ...singleJoke, category: 'Misc' }) },
    { name: 'text that exceeds the embed limit after escaping', response: () => HttpResponse.json({ ...singleJoke, joke: '|'.repeat(2049) }) },
    { name: 'a network failure', response: () => HttpResponse.error() },
  ])('reports $name privately and dismisses both messages', async ({ response }, { interaction }) => {
    server.use(http.get(DEVJOKE_MOCK_URL, response));
    const errorLog = vi.spyOn(logger, 'error').mockReturnValue(logger);
    const spanError = vi.spyOn(tracer, 'recordSpanError');
    const errorReply = mockDeep<Message>();
    errorReply.id = 'devjoke-error';
    interaction.followUp.mockImplementationOnce(async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      return errorReply;
    });

    await execute(interaction);

    expect(spanError).toHaveBeenCalledExactlyOnceWith(expect.any(Error), 'err-devjoke-fetch-failed');
    expect(errorLog).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledExactlyOnceWith('Fetching a developer joke…');
    expect(interaction.followUp).toHaveBeenCalledExactlyOnceWith({
      content: 'Could not get a developer joke. Try again shortly.',
      flags: MessageFlags.Ephemeral,
    });
    expect(interaction.editReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
    await vi.advanceTimersByTimeAsync(9_999);
    expect(interaction.deleteReply).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply.mock.calls).toEqual([['@original'], ['devjoke-error']]);
  });

  chatInputCommandInteractionTest('cleans up the loading reply if Discord rejects the public edit', async ({ interaction }) => {
    const error = new Error('Discord unavailable');
    interaction.editReply.mockImplementationOnce(async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      throw error;
    });

    await expect(execute(interaction)).rejects.toBe(error);

    await vi.advanceTimersByTimeAsync(0);
    expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
    expect(interaction.followUp).not.toHaveBeenCalled();
  });
});
