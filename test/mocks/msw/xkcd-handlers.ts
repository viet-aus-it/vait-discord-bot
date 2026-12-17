import { HttpResponse, http } from 'msw/http';
import type { HttpHandler } from 'msw/http';

const XKCD_URL = 'https://xkcd.com/';

export const xkcdComic = {
  title: 'A comic',
  alt: 'The original alt text.',
  img: 'https://imgs.xkcd.com/comics/example.png',
  year: '2006',
  month: '1',
  day: '3',
};

export const xkcdHandlers: HttpHandler[] = [
  http.get(`${XKCD_URL}info.0.json`, () => HttpResponse.json({ ...xkcdComic, num: 500 })),
  http.get(`${XKCD_URL}:number/info.0.json`, ({ params }) => HttpResponse.json({ ...xkcdComic, num: Number(params.number) })),
];
