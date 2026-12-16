import { describe, expect, it } from 'vitest';

import { sydney } from '../../utils/date';
import { announcementPayloads } from './announcements';
import { celebrationDate, parseBirthday, upcomingDate } from './utils';

describe('birthday dates and announcements', () => {
  it('uses Sydney dates across daylight saving changes', () => {
    expect(sydney(new Date('2026-01-10T22:00:00Z'))).toEqual({ date: '2026-01-11', time: '09:00:00' });
    expect(sydney(new Date('2026-07-10T23:00:00Z'))).toEqual({ date: '2026-07-11', time: '09:00:00' });
  });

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

  it('shows only supplied ages and only mentions intended users', () => {
    const [payload] = announcementPayloads([{ userId: '123', age: 31 }, { userId: '456' }], '2026-02-28');
    expect(payload.allowedMentions).toEqual({ parse: [], users: ['123', '456'] });
    expect(JSON.stringify(payload)).toContain('Turning 31!');
    expect(JSON.stringify(payload)).not.toContain('1995');
    expect(JSON.stringify(payload)).not.toContain('<@456> • Turning');
  });

  it('keeps sample previews private and free of mentions', () => {
    const [preview] = announcementPayloads([{ userId: '123', age: 31 }], '2026-02-28', true);
    expect(preview.allowedMentions?.users).toEqual([]);
    expect(JSON.stringify(preview)).toContain('Turning 31!');
    expect(JSON.stringify(preview)).not.toContain('<@');
  });
});
