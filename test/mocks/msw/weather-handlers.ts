import { type HttpHandler, HttpResponse, http } from 'msw/http';

import { FORECAST_URL, GEOCODING_URL } from '../../../src/slash-commands/weather/fetch-weather';

export const hanoi = { name: 'Hanoi', admin1: 'hanoi', country: 'Vietnam', latitude: 21.0245, longitude: 105.84117 };
export const sydney = { name: 'Sydney', admin1: 'New South Wales', country: 'Australia', latitude: -33.86785, longitude: 151.20732 };
export const hoChiMinhCity = { name: 'Ho Chi Minh City', admin1: 'Ho Chi Minh City (HCMC)', country: 'Vietnam', latitude: 10.82302, longitude: 106.62965 };

export const weatherFixture = () => {
  const dates = ['2026-12-17', '2026-12-18', '2026-12-19'];
  return {
    current: {
      time: '2026-12-17T23:45',
      temperature_2m: 25,
      apparent_temperature: 27,
      relative_humidity_2m: 76,
      is_day: 0,
      weather_code: 0,
      wind_speed_10m: 9,
      wind_direction_10m: 23,
      surface_pressure: 1016.5,
    },
    hourly: {
      time: dates.flatMap((date) => Array.from({ length: 24 }, (_, hour) => `${date}T${String(hour).padStart(2, '0')}:00`)),
      visibility: Array.from({ length: 72 }, (_, index) => (index === 23 ? 12_350 : 5_000)),
    },
    daily: {
      time: dates,
      weather_code: [0, 61, 95],
      temperature_2m_min: [20, 21, 22],
      temperature_2m_max: [28, 29, 30],
      sunrise: dates.map((date) => `${date}T04:48`),
      sunset: dates.map((date) => `${date}T18:40`),
      uv_index_max: [7.9, 8, 11],
      precipitation_probability_max: [0, 42, 85],
    },
  };
};

export const weatherHandlers: HttpHandler[] = [
  http.get(GEOCODING_URL, ({ request }) => {
    const { searchParams } = new URL(request.url);
    if (searchParams.get('count') !== '5' || searchParams.get('language') !== 'en' || searchParams.get('format') !== 'json') {
      return HttpResponse.json({ reason: 'Unexpected geocoding parameters' }, { status: 400 });
    }
    switch (searchParams.get('name')?.toLowerCase()) {
      case 'hanoi':
        return HttpResponse.json({ results: [hanoi, { name: 'Other Hanoi', latitude: 0, longitude: 0 }] });
      case 'sydney':
      case 'sydney, nsw':
        return HttpResponse.json({ results: [sydney] });
      case 'ho chi minh city':
        return HttpResponse.json({ results: [hoChiMinhCity] });
      default:
        return HttpResponse.json({ generationtime_ms: 0.1 });
    }
  }),
  http.get(FORECAST_URL, ({ request }) => {
    const { searchParams } = new URL(request.url);
    const coordinates = [searchParams.get('latitude'), searchParams.get('longitude')].join(',');
    if (!['-27.47,153.03', '21.0245,105.84117', '-33.86785,151.20732', '10.82302,106.62965'].includes(coordinates)) {
      return HttpResponse.json({ reason: 'Unexpected forecast coordinates' }, { status: 400 });
    }
    return HttpResponse.json(weatherFixture());
  }),
];
