import { HttpResponse, http } from 'msw/http';

export const DEVJOKE_MOCK_URL = 'https://v2.jokeapi.dev/joke/:category';

export const singleJoke = {
  error: false,
  category: 'Programming',
  type: 'single',
  joke: 'A SQL query walks into a bar and asks two tables, "Can I join you?"',
};

export const devjokeHandlers = [http.get(DEVJOKE_MOCK_URL, () => HttpResponse.json(singleJoke))];
