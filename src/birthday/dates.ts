import type { birthday } from '../shared/db/schema/schema';
import { addCalendarDays } from '../shared/lib/date';

export const months = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat('en-AU', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2000, index, 1))
);

const leap = (year: number) => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
const monthLength = (month: number, year: number) => (month === 2 ? (leap(year) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31);

export const parseBirthday = (dayText: string, monthText: string, yearText: string, showAge: boolean, today: string) => {
  const day = Number(dayText);
  const month = Number(monthText);
  const birthYear = yearText === '' ? null : Number(yearText);

  if (!/^\d{1,2}$/.test(dayText) || day < 1 || day > 31 || !Number.isInteger(month) || month < 1 || month > 12) {
    return 'Enter a day from 1 to 31 and select a month.';
  }
  if (birthYear !== null && (!/^\d{4}$/.test(yearText) || birthYear < 1)) return 'Enter a valid four-digit birth year.';
  if (day > monthLength(month, birthYear ?? 2000)) return 'Enter a valid calendar date.';
  if (showAge && birthYear === null) return 'Enter a birth year to display your age, or select No.';

  const date = [yearText, monthText.padStart(2, '0'), dayText.padStart(2, '0')].join('-');
  if (birthYear !== null && date > today) return 'Your birthday cannot be in the future.';

  return { day, month, birthYear, showAge };
};

type Birthday = typeof birthday.$inferSelect;
export const describeBirthday = ({ day, month, birthYear, showAge }: Birthday) => {
  return `${day} ${months[month - 1]}${birthYear === null ? '' : ` ${String(birthYear).padStart(4, '0')}`}. Display age: ${showAge ? 'Yes' : 'No'}.`;
};

export const celebrationDate = (row: Pick<Birthday, 'day' | 'month'>, year: number) => {
  const day = row.month === 2 && row.day === 29 && !leap(year) ? 28 : row.day;

  return [String(year).padStart(4, '0'), String(row.month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
};

export const upcomingDate = (row: Pick<Birthday, 'day' | 'month'>, today: string) => {
  const year = Number(today.slice(0, 4));
  const thisYear = celebrationDate(row, year);
  const next = thisYear < today ? celebrationDate(row, year + 1) : thisYear;

  return next <= addCalendarDays(today, 30) ? next : null;
};
