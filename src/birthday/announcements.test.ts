import { describe, expect, it } from 'vitest';

import { sydney } from '../shared/lib/date';
import { announcementPayloads } from './announcements';

describe('birthday announcements', () => {
  it('uses Sydney dates across daylight saving changes', () => {
    expect(sydney(new Date('2026-01-10T22:00:00Z'))).toEqual({ date: '2026-01-11', time: '09:00:00' });
    expect(sydney(new Date('2026-07-10T23:00:00Z'))).toEqual({ date: '2026-07-11', time: '09:00:00' });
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
