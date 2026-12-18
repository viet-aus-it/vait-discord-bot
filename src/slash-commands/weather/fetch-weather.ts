import wretch from 'wretch';
import { z } from 'zod';

export const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
export const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

export const DEFAULT_LOCATION = {
  name: 'Melbourne',
  admin1: 'Victoria',
  country: 'Australia',
  latitude: -37.81,
  longitude: 144.96,
};

const locationSchema = z.object({
  name: z.string().trim().min(1),
  admin1: z.string().trim().nullish(),
  country: z.string().trim().nullish(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
const geocodingSchema = z.object({
  results: z.union([z.tuple([]), z.tuple([locationSchema], z.unknown())]).optional(),
  error: z.literal(false).optional(),
});
const localTime = z.iso.datetime({ local: true, precision: -1 }).regex(/\d$/);
const percentage = z.number().min(0).max(100);
const nonNegative = z.number().nonnegative();
const weatherCode = z.number().int().nonnegative();
const forecastSchema = z.object({
  current: z.object({
    time: localTime,
    temperature_2m: z.number(),
    relative_humidity_2m: percentage.nullish(),
    apparent_temperature: z.number().nullish(),
    is_day: z.union([z.literal(0), z.literal(1)]).nullish(),
    weather_code: weatherCode.nullish(),
    surface_pressure: nonNegative.nullish(),
    wind_speed_10m: nonNegative.nullish(),
    wind_direction_10m: z.number().min(0).max(360).nullish(),
  }),
  hourly: z
    .object({
      time: z.array(localTime),
      visibility: z.array(nonNegative.nullable()).nullish(),
    })
    .refine(({ time, visibility }) => visibility == null || time.length === visibility.length, {
      path: ['visibility'],
      error: 'Hourly visibility must align with hourly times',
    })
    .nullish(),
  daily: z.object({
    time: z.array(z.iso.date()).length(3),
    weather_code: z.array(weatherCode.nullable()).length(3).nullish(),
    temperature_2m_max: z.array(z.number().nullable()).length(3).nullish(),
    temperature_2m_min: z.array(z.number().nullable()).length(3).nullish(),
    sunrise: z.array(localTime.nullable()).length(3).nullish(),
    sunset: z.array(localTime.nullable()).length(3).nullish(),
    uv_index_max: z.array(nonNegative.nullable()).length(3).nullish(),
    precipitation_probability_max: z.array(percentage.nullable()).length(3).nullish(),
  }),
});

export type Location = z.infer<typeof locationSchema>;

const requestWeather = <Schema extends z.ZodType>(url: string, params: URLSearchParams, schema: Schema) =>
  wretch(url)
    .options({ signal: AbortSignal.timeout(5_000) })
    .get(`?${params}`)
    .json<unknown>()
    .then((response) => schema.parse(response));

const searchLocation = async (name: string) => {
  const params = new URLSearchParams({ name, count: '5', language: 'en', format: 'json' });
  const { results } = await requestWeather(GEOCODING_URL, params, geocodingSchema);

  return results?.[0];
};

// Undefined means no geocoding match; request and validation failures throw.
export const findLocation = async (input?: string | null): Promise<Location | undefined> => {
  const query = input?.trim().replace(/\s+/g, ' ') ?? '';
  if (!query) return DEFAULT_LOCATION;

  let location = await searchLocation(query);
  const lastSpace = query.lastIndexOf(' ');

  if (!location && lastSpace !== -1 && !query.includes(',')) {
    location = await searchLocation(`${query.slice(0, lastSpace)}, ${query.slice(lastSpace + 1)}`);
  }

  return location;
};

export const fetchForecast = async (location: Location) => {
  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m',
    hourly: 'visibility',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max',
    timezone: 'auto',
    forecast_days: '3',
    temperature_unit: 'celsius',
    wind_speed_unit: 'kmh',
  });
  const forecast = await requestWeather(FORECAST_URL, params, forecastSchema);

  return { location, ...forecast };
};

export type WeatherData = Awaited<ReturnType<typeof fetchForecast>>;
