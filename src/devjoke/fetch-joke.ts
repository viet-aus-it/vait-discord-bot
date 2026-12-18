import wretch from 'wretch';
import { z } from 'zod';

const JOKE_API_URL = 'https://v2.jokeapi.dev/joke/Programming?safe-mode';
const REQUEST_TIMEOUT_MS = 5_000;

const jokeText = z.string().trim().min(1).max(4096);
const jokeResponse = z.object({ error: z.literal(false), category: z.literal('Programming') });
const jokeSchema = z.discriminatedUnion('type', [
  jokeResponse.extend({ type: z.literal('single'), joke: jokeText }),
  jokeResponse.extend({ type: z.literal('twopart'), setup: jokeText, delivery: jokeText }),
]);

const jokeApi = wretch(JOKE_API_URL);

export const fetchJoke = async () => {
  const response = await jokeApi
    .options({ signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    .get()
    .json<unknown>();

  return jokeSchema.parse(response);
};
