import { EmbedBuilder, type InteractionEditReplyOptions, type Message, MessageFlags } from 'discord.js';
import { delay } from 'msw';
import { HttpResponse, http } from 'msw/http';
import { afterEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { captor, mockDeep } from 'vitest-mock-extended';

import { weather } from '.';
import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { server } from '../../../test/mocks/msw/server';
import { hanoi, hoChiMinhCity, sydney, weatherFixture } from '../../../test/mocks/msw/weather-handlers';
import { FORECAST_URL, GEOCODING_URL, fetchWeather } from './fetch-weather';
import { buildWeatherEmbed } from './weather-embed';

const separator = '\\_'.repeat(38);

describe('weather', () => {
  afterEach(() => vi.useRealTimers());

  chatInputCommandInteractionTest('publishes the first ranked location and a three-day local forecast', async ({ interaction }) => {
    interaction.options.getString.mockReturnValueOnce('Hanoi');
    interaction.editReply.mockImplementationOnce(async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      return mockDeep<Message>();
    });

    await weather(interaction);

    const reply = captor<InteractionEditReplyOptions>();
    expect(interaction.reply).toHaveBeenCalledExactlyOnceWith('Fetching weather…');
    expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith(reply);
    expect(interaction.followUp).not.toHaveBeenCalled();
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    expect(reply.value.content).toBeNull();
    expect(reply.value.embeds).toHaveLength(1);
    const builder = reply.value.embeds?.[0];
    expect.assert(builder instanceof EmbedBuilder);
    const embed = builder.toJSON();
    expect(embed).toMatchObject({
      title: 'Hanoi, Vietnam',
      description: '# 🌙 25°C\n**Clear sky** · Feels like 27°C\n' + separator,
      color: 0x34495e,
      url: 'https://open-meteo.com/',
      footer: { text: 'Weather data by Open-Meteo' },
    });
    expect(embed.fields).toEqual([
      { name: '💧 Humidity', value: '76%', inline: true },
      { name: '💨 Wind', value: '9 km/h NNE', inline: true },
      { name: '☀️ Max UV today', value: '7.9 (High)', inline: true },
      { name: '👁️ Visibility', value: '12.35 km', inline: true },
      { name: '🌅 Sunrise', value: '04:48', inline: true },
      { name: '🌇 Sunset', value: '18:40', inline: true },
      { name: separator, value: '**3-day forecast**', inline: false },
      { name: 'Today', value: '☀️ Clear sky\n**20 – 28°C**\n🌧️ Up to 0%', inline: true },
      { name: 'Fri, 18 Dec', value: '🌧️ Light rain\n**21 – 29°C**\n🌧️ Up to 42%', inline: true },
      { name: 'Sat, 19 Dec', value: '⛈️ Thunderstorm\n**22 – 30°C**\n🌧️ Up to 85%', inline: true },
    ]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
  });

  for (const input of [null, '  ']) {
    chatInputCommandInteractionTest(`defaults ${input === null ? 'omitted' : 'blank'} input to Melbourne without geocoding`, async ({ interaction }) => {
      const geocode = vi.fn(() => HttpResponse.error());
      const forecast = vi.fn(({ request }: { request: Request }) => {
        const { searchParams } = new URL(request.url);
        expect([searchParams.get('latitude'), searchParams.get('longitude')]).toEqual(['-37.81', '144.96']);
      });
      server.use(http.get(GEOCODING_URL, geocode), http.get(FORECAST_URL, forecast));
      interaction.options.getString.mockReturnValueOnce(input);

      await weather(interaction);

      expect(geocode).not.toHaveBeenCalled();
      expect(forecast).toHaveBeenCalledOnce();
      expect(interaction.editReply).toHaveBeenCalledExactlyOnceWith({
        content: null,
        embeds: [expect.objectContaining({ data: expect.objectContaining({ title: 'Melbourne, Victoria, Australia' }) })],
      });
    });
  }

  test.each([
    ['Sydney', ['Sydney'], sydney],
    ['sydney', ['sydney'], sydney],
    ['Sydney NSW', ['Sydney NSW', 'Sydney, NSW'], sydney],
    ['Sydney, NSW', ['Sydney, NSW'], sydney],
    ['  sydney  \t  nsw  ', ['sydney nsw', 'sydney, nsw'], sydney],
    ['  Ho   Chi Minh  City ', ['Ho Chi Minh City'], hoChiMinhCity],
  ] as const)('resolves %s using the expected geocoding searches', async (query, searches, location) => {
    const names: (string | null)[] = [];
    const trackGeocoding = ({ request }: { request: Request }) => {
      const url = new URL(request.url);
      if (url.origin + url.pathname === GEOCODING_URL) names.push(url.searchParams.get('name'));
    };
    server.events.on('request:start', trackGeocoding);
    onTestFinished(() => {
      server.events.removeListener('request:start', trackGeocoding);
    });

    expect((await fetchWeather(query)).location).toEqual(location);
    expect(names).toEqual(searches);
  });

  test('accepts an omitted region and a null country on the first ranked result', async () => {
    const location = { name: sydney.name, latitude: sydney.latitude, longitude: sydney.longitude, country: null };
    server.use(http.get(GEOCODING_URL, () => HttpResponse.json({ results: [location, sydney] })));

    expect((await fetchWeather('Sydney')).location).toEqual(location);
  });

  test('encodes the search and requests the forecast for the ranked coordinates', async () => {
    const geocode = vi.fn(({ request }: { request: Request }) => {
      expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({
        name: 'São Paulo, Brasil & região #1?',
        count: '5',
        language: 'en',
        format: 'json',
      });
      return HttpResponse.json({ results: [hanoi] });
    });
    const forecast = vi.fn(({ request }: { request: Request }) => {
      expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({
        latitude: '21.0245',
        longitude: '105.84117',
        current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m',
        hourly: 'visibility',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max',
        timezone: 'auto',
        forecast_days: '3',
        temperature_unit: 'celsius',
        wind_speed_unit: 'kmh',
      });
      return HttpResponse.json(weatherFixture());
    });
    server.use(http.get(GEOCODING_URL, geocode), http.get(FORECAST_URL, forecast));

    const data = await fetchWeather('  São Paulo, Brasil & região #1?  ');

    expect(data.location).toEqual(hanoi);
    expect(geocode).toHaveBeenCalledOnce();
    expect(forecast).toHaveBeenCalledOnce();
    expect(geocode).toHaveBeenCalledBefore(forecast);
  });

  test('uses a daytime clear icon and omits unavailable optional metrics', async () => {
    const fixture = weatherFixture();
    server.use(
      http.get(FORECAST_URL, () =>
        HttpResponse.json({
          current: { time: '2026-12-17T12:15', temperature_2m: 25, weather_code: 0, is_day: 1, apparent_temperature: null },
          hourly: { ...fixture.hourly, visibility: fixture.hourly.visibility.map(() => null) },
          daily: { time: fixture.daily.time, weather_code: [999, null, 86], temperature_2m_max: [28, null, 30], sunrise: null },
        })
      )
    );

    const embed = buildWeatherEmbed(await fetchWeather()).toJSON();

    expect(embed.description).toBe('# ☀️ 25°C\n**Clear sky**\n' + separator);
    expect(embed.fields?.map(({ name }) => name)).toEqual([separator, 'Today', 'Fri, 18 Dec', 'Sat, 19 Dec']);
    expect(embed.fields?.[1]?.value).toBe('🌡️ Condition unavailable\n**High 28°C**\n🌧️ Unavailable');
    expect(embed.fields?.[2]?.value).toContain('Temperatures unavailable');
    expect(embed.fields?.[3]?.value).toContain('🌨️ Heavy snow showers');
  });

  test.each([
    [0, 1, 0xf1c40f],
    [0, 0, 0x34495e],
    [1, 0, 0x34495e],
    [0, null, 0x3498db],
    [3, 0, 0x95a5a6],
    [51, 1, 0x3498db],
    [95, 0, 0x9b59b6],
    [75, 1, 0xaed6f1],
    [45, 0, 0xbdc3c7],
    [999, 1, 0x3498db],
  ] as const)('selects the accent for WMO code %s with is_day %s', (weatherCode, isDay, colour) => {
    const fixture = weatherFixture();
    const current = { ...fixture.current, weather_code: weatherCode, is_day: isDay, apparent_temperature: 0 };
    const embed = buildWeatherEmbed({ location: hanoi, ...fixture, current }).toJSON();

    expect(embed.color).toBe(colour);
    expect(embed.description).toContain(' · Feels like 0°C');
    if (weatherCode === 999) expect(embed.description).toBe('# 🌡️ 25°C\n**Condition unavailable** · Feels like 0°C\n' + separator);
  });

  test.each([
    [2.9, 'Low'],
    [3, 'Moderate'],
    [5.9, 'Moderate'],
    [6, 'High'],
    [8, 'Very high'],
    [10.9, 'Very high'],
    [11, 'Extreme'],
  ])('formats UV index %s as %s', (uv, severity) => {
    const fixture = weatherFixture();
    fixture.daily.uv_index_max[0] = uv;
    const embed = buildWeatherEmbed({ location: hanoi, ...fixture, current: { ...fixture.current, is_day: 0 } }).toJSON();

    expect(embed.fields).toContainEqual({ name: '☀️ Max UV today', value: `${uv} (${severity})`, inline: true });
  });

  for (const [name, endpoint, response] of [
    ['absent results', GEOCODING_URL, () => HttpResponse.json({})],
    ['empty results', GEOCODING_URL, () => HttpResponse.json({ results: [] })],
    ['no results for either search', GEOCODING_URL, () => HttpResponse.json({ generationtime_ms: 0.1 })],
    ['geocoding network failure', GEOCODING_URL, () => HttpResponse.error()],
    ['geocoding failure', GEOCODING_URL, () => HttpResponse.json({ reason: 'Unavailable' }, { status: 503 })],
    ['malformed geocoding JSON', GEOCODING_URL, () => HttpResponse.text('{')],
    ['geocoding error payload', GEOCODING_URL, () => HttpResponse.json({ error: true, reason: 'Unavailable' })],
    ['malformed location', GEOCODING_URL, () => HttpResponse.json({ results: [{ name: 'Hanoi' }] })],
    ['forecast failure', FORECAST_URL, () => HttpResponse.error()],
    ['malformed JSON', FORECAST_URL, () => HttpResponse.text('{')],
    ['invalid forecast', FORECAST_URL, () => HttpResponse.json({ current: {} })],
    [
      'misaligned daily data',
      FORECAST_URL,
      () => {
        const fixture = weatherFixture();
        return HttpResponse.json({ ...fixture, daily: { ...fixture.daily, weather_code: [0, 1] } });
      },
    ],
    [
      'misaligned hourly data',
      FORECAST_URL,
      () => {
        const fixture = weatherFixture();
        return HttpResponse.json({ ...fixture, hourly: { ...fixture.hourly, visibility: [100] } });
      },
    ],
  ] as const) {
    chatInputCommandInteractionTest(`reports ${name} privately and dismisses the error after 10 seconds`, async ({ interaction }) => {
      const request = vi.fn(response);
      const forecast = vi.fn(() => HttpResponse.error());
      server.use(http.get(endpoint, request));
      if (endpoint === GEOCODING_URL) server.use(http.get(FORECAST_URL, forecast));
      const triesFallback = name === 'no results for either search';
      interaction.options.getString.mockReturnValueOnce(endpoint === FORECAST_URL || name.endsWith('results') ? 'Hanoi' : 'Sydney NSW');
      const errorReply = mockDeep<Message>();
      errorReply.id = 'weather-error';
      interaction.followUp.mockImplementationOnce(async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        return errorReply;
      });

      await weather(interaction);

      expect(request).toHaveBeenCalledTimes(triesFallback ? 2 : 1);
      expect(forecast).not.toHaveBeenCalled();
      expect(interaction.followUp).toHaveBeenCalledExactlyOnceWith({
        content:
          name.endsWith('results') || triesFallback
            ? 'Could not find that location. Try a city name or use a comma, for example Sydney, NSW.'
            : 'Could not get weather for that location. Check the location name or try again later.',
        flags: MessageFlags.Ephemeral,
      });
      expect(interaction.reply).toHaveBeenCalledExactlyOnceWith('Fetching weather…');
      expect(interaction.editReply).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(0);
      expect(interaction.deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
      await vi.advanceTimersByTimeAsync(9_999);
      expect(interaction.deleteReply).toHaveBeenCalledOnce();
      await vi.advanceTimersByTimeAsync(1);
      expect(interaction.deleteReply.mock.calls).toEqual([['@original'], ['weather-error']]);
    });
  }

  test.each([
    [GEOCODING_URL, 'Hanoi'],
    [FORECAST_URL, undefined],
  ])(
    'aborts %s after five seconds',
    async (endpoint, query) => {
      server.use(
        http.get(endpoint, async () => {
          await delay('infinite');
          return HttpResponse.json({});
        })
      );

      await expect(fetchWeather(query)).rejects.toMatchObject({ failure: 'request', cause: { name: 'TimeoutError' } });
    },
    7_000
  );
});
