import { describe, expect, it } from 'vitest';

import { addCalendarDays, sydney } from './date';

describe('date', () => {
  it('moves Sydney clocks forward at the start of daylight saving', () => {
    expect(sydney(new Date('2026-10-03T15:59:59Z'))).toEqual({ date: '2026-10-04', time: '01:59:59' });
    expect(sydney(new Date('2026-10-03T16:00:00Z'))).toEqual({ date: '2026-10-04', time: '03:00:00' });
  });

  it('moves Sydney clocks back at the end of daylight saving', () => {
    expect(sydney(new Date('2026-04-04T15:59:59Z'))).toEqual({ date: '2026-04-05', time: '02:59:59' });
    expect(sydney(new Date('2026-04-04T16:00:00Z'))).toEqual({ date: '2026-04-05', time: '02:00:00' });
  });

  it('uses the Sydney date at local midnight and rolls calendar dates across years', () => {
    expect(sydney(new Date('2026-12-31T13:00:00Z'))).toEqual({ date: '2027-01-01', time: '00:00:00' });
    expect(addCalendarDays('2026-12-31', 30)).toBe('2027-01-30');
    expect(addCalendarDays('2028-02-28', 1)).toBe('2028-02-29');
  });
});
