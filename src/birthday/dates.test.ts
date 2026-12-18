import { describe, expect, it } from 'vitest';

import { celebrationDate, parseBirthday, upcomingDate } from './dates';

describe('birthday dates', () => {
  it('validates dates without silently changing age consent', () => {
    expect(parseBirthday('29', '2', '', false, '2026-02-28')).toEqual({ day: 29, month: 2, birthYear: null, showAge: false });
    expect(typeof parseBirthday('29', '2', '2001', false, '2026-02-28')).toBe('string');
    expect(typeof parseBirthday('1', '1', '27', false, '2026-02-28')).toBe('string');
    expect(typeof parseBirthday('1', '1', '2027', false, '2026-02-28')).toBe('string');
    expect(typeof parseBirthday('29', '2', '', true, '2026-02-28')).toBe('string');
  });

  it('observes leap days and the inclusive upcoming window', () => {
    expect(celebrationDate({ day: 29, month: 2 }, 2026)).toBe('2026-02-28');
    expect(celebrationDate({ day: 29, month: 2 }, 2028)).toBe('2028-02-29');
    expect(upcomingDate({ day: 30, month: 1 }, '2026-12-31')).toBe('2027-01-30');
    expect(upcomingDate({ day: 31, month: 1 }, '2026-12-31')).toBeNull();
  });
});
