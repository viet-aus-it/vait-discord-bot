import { setupServer } from 'msw/node';

import { aocHandlers } from './aoc-handlers';
import { devjokeHandlers } from './devjoke-handlers';
import { qotdHandlers } from './qotd-handlers';
import { weatherHandlers } from './weather-handlers';
import { xkcdHandlers } from './xkcd-handlers';

export const server = setupServer(...aocHandlers, ...devjokeHandlers, ...qotdHandlers, ...weatherHandlers, ...xkcdHandlers);
