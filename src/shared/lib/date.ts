// Reference: https://date-fns.org/v2.29.3/docs/parse
import { tz } from '@date-fns/tz';
import { addDays, format, getUnixTime, parse } from 'date-fns';

// Reference: https://date-fns.org/v2.29.3/docs/parse
export const DAY_MONTH_YEAR_FORMAT = 'dd/MM/yyyy';
export const DAY_MONTH_YEAR_HOUR_MINUTE_FORMAT = 'dd/MM/yyyy HH:mm';

const SYDNEY = tz('Australia/Sydney');
const UTC = tz('UTC');

export const sydney = (now: Date) => ({
  date: format(now, 'yyyy-MM-dd', { in: SYDNEY }),
  time: format(now, 'HH:mm:ss', { in: SYDNEY }),
});

export const addCalendarDays = (date: string, days: number) => format(addDays(new Date(date), days, { in: UTC }), 'yyyy-MM-dd');

export const convertDateToEpoch = (input: string) => {
  const date = parse(input, DAY_MONTH_YEAR_HOUR_MINUTE_FORMAT, new Date());
  return getUnixTime(date);
};

export const getCurrentUnixTime = () => {
  return getUnixTime(new Date());
};
