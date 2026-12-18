import wretch from 'wretch';

import { AocLeaderboard } from './schema';

const getAocClient = (aocKey: string) => {
  return wretch('https://adventofcode.com')
    .options({ credentials: 'same-origin' })
    .headers({
      Cookie: `session=${aocKey}`,
      'User-Agent': 'https://github.com/viet-aus-it/discord-bot by admin@vietausit.com',
    });
};

export const fetchLeaderboard = async (aocKey: string, leaderboardId: string, year: number) => {
  const result = await getAocClient(aocKey).url(`/${year}/leaderboard/private/view/${leaderboardId}.json`).get().json();

  const parsedResult = AocLeaderboard.safeParse(result);
  if (!parsedResult.success) {
    throw new Error(parsedResult.error.stack);
  }

  return parsedResult.data;
};
