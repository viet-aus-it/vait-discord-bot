import { Result } from 'oxide.ts';
import wretch from 'wretch';

export const WEATHER_URL = 'https://wttr.in/';
export const ARGUMENTS = '?0mMT';

const constructWeatherLocation = (where: string) => {
  return where.replaceAll(' ', '+') + ARGUMENTS;
};

const weatherApi = wretch(WEATHER_URL);

export const fetchWeather = async (where: string) => {
  const response = await Result.safe(weatherApi.headers({ 'User-Agent': 'curl', 'Content-Type': 'text/plain' }).get(constructWeatherLocation(where)).text());
  if (response.isErr()) {
    const err = response.unwrapErr() as { status?: number };
    throw new Error(`ERROR IN FETCHING WEATHER: ERROR ${err.status}`, { cause: err });
  }

  return response.unwrap();
};
