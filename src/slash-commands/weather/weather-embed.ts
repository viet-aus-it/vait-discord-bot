import { EmbedBuilder } from 'discord.js';

import type { WeatherData } from './fetch-weather';

const COLOURS = {
  clearDay: 0xf1c40f,
  clearNight: 0x34495e,
  cloudy: 0x95a5a6,
  rain: 0x3498db,
  thunderstorm: 0x9b59b6,
  snow: 0xaed6f1,
  fog: 0xbdc3c7,
};

const SEPARATOR = '\\_'.repeat(38);

const WEATHER_CONDITIONS: Partial<Record<number, [emoji: string, description: string, colour: number]>> = {
  0: ['☀️', 'Clear sky', COLOURS.clearDay],
  1: ['🌤️', 'Mainly clear', COLOURS.clearDay],
  2: ['⛅', 'Partly cloudy', COLOURS.cloudy],
  3: ['☁️', 'Overcast', COLOURS.cloudy],
  45: ['🌫️', 'Fog', COLOURS.fog],
  48: ['🌫️', 'Rime fog', COLOURS.fog],
  51: ['🌦️', 'Light drizzle', COLOURS.rain],
  53: ['🌦️', 'Moderate drizzle', COLOURS.rain],
  55: ['🌧️', 'Dense drizzle', COLOURS.rain],
  56: ['🌧️', 'Light freezing drizzle', COLOURS.rain],
  57: ['🌧️', 'Dense freezing drizzle', COLOURS.rain],
  61: ['🌧️', 'Light rain', COLOURS.rain],
  63: ['🌧️', 'Moderate rain', COLOURS.rain],
  65: ['🌧️', 'Heavy rain', COLOURS.rain],
  66: ['🌧️', 'Light freezing rain', COLOURS.rain],
  67: ['🌧️', 'Heavy freezing rain', COLOURS.rain],
  71: ['🌨️', 'Light snowfall', COLOURS.snow],
  73: ['🌨️', 'Moderate snowfall', COLOURS.snow],
  75: ['❄️', 'Heavy snowfall', COLOURS.snow],
  77: ['🌨️', 'Snow grains', COLOURS.snow],
  80: ['🌦️', 'Light rain showers', COLOURS.rain],
  81: ['🌧️', 'Moderate rain showers', COLOURS.rain],
  82: ['🌧️', 'Violent rain showers', COLOURS.rain],
  85: ['🌨️', 'Light snow showers', COLOURS.snow],
  86: ['🌨️', 'Heavy snow showers', COLOURS.snow],
  95: ['⛈️', 'Thunderstorm', COLOURS.thunderstorm],
  96: ['⛈️', 'Thunderstorm with light hail', COLOURS.thunderstorm],
  97: ['⛈️', 'Heavy thunderstorm', COLOURS.thunderstorm],
  99: ['⛈️', 'Thunderstorm with heavy hail', COLOURS.thunderstorm],
};

const COMPASS_POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

const weatherCondition = (code: number | null | undefined, daylight: 0 | 1 | null | undefined = 1) => {
  const [emoji, description, colour] = WEATHER_CONDITIONS[code ?? -1] ?? ['🌡️', 'Condition unavailable', COLOURS.rain];

  if (code === 0 || code === 1) {
    if (daylight === 0) return { emoji: '🌙', description, colour: COLOURS.clearNight };

    if (daylight == null) return { emoji: '✨', description, colour: COLOURS.rain };
  }

  return { emoji, description, colour };
};

const uvSeverity = (index: number) => {
  if (index < 3) return 'Low';
  if (index < 6) return 'Moderate';
  if (index < 8) return 'High';
  if (index < 11) return 'Very high';
  return 'Extreme';
};

const formatDay = new Intl.DateTimeFormat('en-AU', {
  day: 'numeric',
  month: 'short',
  weekday: 'short',
  timeZone: 'UTC',
});

const forecastFields = (daily: WeatherData['daily']) =>
  daily.time.map((date, index) => {
    const { emoji, description } = weatherCondition(daily.weather_code?.[index]);

    const min = daily.temperature_2m_min?.[index];
    const max = daily.temperature_2m_max?.[index];
    const peakRain = daily.precipitation_probability_max?.[index];

    const temperatures =
      min != null && max != null ? `${min} – ${max}°C` : min != null ? `Low ${min}°C` : max != null ? `High ${max}°C` : 'Temperatures unavailable';

    const rain = peakRain == null ? 'Unavailable' : `Up to ${peakRain}%`;

    return {
      name: index === 0 ? 'Today' : formatDay.format(new Date(date)),
      value: `${emoji} ${description}\n**${temperatures}**\n🌧️ ${rain}`,
      inline: true,
    };
  });

export const buildWeatherEmbed = ({ location, current, hourly, daily }: WeatherData) => {
  const locationParts = [location.name, location.admin1, location.country].filter((part) => Boolean(part));

  const title = locationParts.filter((part, index) => locationParts.findIndex((other) => other?.toLowerCase() === part?.toLowerCase()) === index).join(', ');

  const uv = daily.uv_index_max?.[0];

  const windDegrees = current.wind_direction_10m;

  const windDirection = windDegrees == null ? '' : ` ${COMPASS_POINTS[Math.round(windDegrees / 22.5) % 16]}`;

  const hourIndex = hourly?.time.indexOf(`${current.time.slice(0, 13)}:00`) ?? -1;

  const visibility = hourly?.visibility?.[hourIndex];

  const { emoji, description, colour } = weatherCondition(current.weather_code, current.is_day ?? null);

  const feelsLike = current.apparent_temperature == null ? '' : ` · Feels like ${current.apparent_temperature}°C`;

  const fields = [
    ['💧 Humidity', current.relative_humidity_2m, '%'],
    ['💨 Wind', current.wind_speed_10m, ` km/h${windDirection}`],
    ['☀️ Max UV today', uv, uv == null ? '' : ` (${uvSeverity(uv)})`],
    ['👁️ Visibility', visibility == null ? undefined : visibility / 1000, ' km'],
    ['🌅 Sunrise', daily.sunrise?.[0]?.slice(11), ''],
    ['🌇 Sunset', daily.sunset?.[0]?.slice(11), ''],
  ] as const;

  return new EmbedBuilder()
    .setTitle(title.slice(0, 256))
    .setURL('https://open-meteo.com/')
    .setDescription(`# ${emoji} ${current.temperature_2m}°C\n` + `**${description}**${feelsLike}\n${SEPARATOR}`)
    .setColor(colour)
    .addFields(
      ...fields.flatMap(([name, value, unit]) => (value == null ? [] : [{ name, value: `${value}${unit}`, inline: true }])),
      {
        name: SEPARATOR,
        value: '**3-day forecast**',
        inline: false,
      },
      ...forecastFields(daily)
    )
    .setFooter({ text: 'Weather data by Open-Meteo' });
};
