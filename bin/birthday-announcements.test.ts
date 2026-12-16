import type { Client, Guild } from 'discord.js';
import { afterEach, expect, it, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { getDiscordClient } from '../src/clients';
import { disconnectDb } from '../src/clients/db';
import { processBirthdayGuild } from '../src/slash-commands/birthday/announcements';
import { listBirthdayAnnouncementGuilds } from '../src/slash-commands/server-settings/utils';
import { loadEnv } from '../src/utils/load-env';
import { logger } from '../src/utils/logger';
import { recordSpanError } from '../src/utils/tracer';
import { shutdownTelemetry } from './telemetry';

const { endSpan } = vi.hoisted(() => ({ endSpan: vi.fn() }));
vi.mock('../src/clients', () => ({ getDiscordClient: vi.fn() }));
vi.mock('../src/clients/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/clients/db')>();
  return { ...actual, disconnectDb: vi.fn(actual.disconnectDb) };
});
vi.mock('../src/slash-commands/birthday/announcements', () => ({ processBirthdayGuild: vi.fn() }));
vi.mock('../src/slash-commands/server-settings/utils', () => ({ listBirthdayAnnouncementGuilds: vi.fn() }));
vi.mock('../src/utils/load-env', () => ({ loadEnv: vi.fn(() => ({ TOKEN: 'test-token' })) }));
vi.mock('../src/utils/logger', () => ({ logger: { error: vi.fn(), info: vi.fn() } }));
vi.mock('../src/utils/tracer', () => ({
  recordSpanError: vi.fn(),
  setSpanAttributes: vi.fn(),
  tracer: { startActiveSpan: (_name: string, callback: (span: { end: typeof endSpan }) => unknown) => callback({ end: endSpan }) },
}));
vi.mock('./telemetry', () => ({ shutdownTelemetry: vi.fn() }));

const originalExitCode = process.exitCode;
afterEach(() => {
  process.exitCode = originalExitCode;
  vi.resetModules();
  vi.useRealTimers();
});

it.each([false, true])('runs before 09:00 Sydney and cleans up (guild failure: %s)', async (fails) => {
  vi.setSystemTime(new Date('2026-07-09T21:00:00Z'));
  const error = new Error('Announcement failed');
  const client = mockDeep<Client>();
  const guilds = ['first', 'second'].map((id) => {
    const guild = mockDeep<Guild>();
    guild.id = id;
    return guild;
  });
  vi.mocked<(id: string) => Promise<Guild>>(client.guilds.fetch).mockResolvedValueOnce(guilds[0]).mockResolvedValueOnce(guilds[1]);
  vi.mocked(getDiscordClient).mockResolvedValue(client);
  vi.mocked(listBirthdayAnnouncementGuilds).mockResolvedValue(guilds.map(({ id }) => ({ guildId: id })));
  if (fails) vi.mocked(processBirthdayGuild).mockRejectedValueOnce(error);

  const { birthdayAnnouncements } = await import('./birthday-announcements');
  await birthdayAnnouncements;

  expect(vi.mocked(processBirthdayGuild).mock.calls).toEqual(guilds.map((guild) => [guild]));
  expect(process.exitCode).toBe(fails ? 1 : 0);
  if (fails) {
    expect(recordSpanError).toHaveBeenCalledWith(error, 'err-birthday-scheduled-guild-failed');
    expect(logger.error).toHaveBeenCalledWith('[birthday]: Guild processing failed', { guildId: 'first', error, stack: error.stack });
  }
  expect(endSpan).toHaveBeenCalledTimes(3);
  expect(client.destroy).toHaveBeenCalledOnce();
  expect(disconnectDb).toHaveBeenCalledOnce();
  expect(shutdownTelemetry).toHaveBeenCalledOnce();
  expect(endSpan.mock.invocationCallOrder[2]).toBeLessThan(vi.mocked(shutdownTelemetry).mock.invocationCallOrder[0]);
});

it('reports a synchronous configuration failure and shuts down', async () => {
  const error = new Error('Invalid configuration');
  vi.mocked(loadEnv).mockImplementationOnce(() => {
    throw error;
  });

  const { birthdayAnnouncements } = await import('./birthday-announcements');
  await birthdayAnnouncements;

  expect(process.exitCode).toBe(1);
  expect(recordSpanError).toHaveBeenCalledWith(error, 'err-birthday-scheduled-job-failed');
  expect(logger.error).toHaveBeenCalledWith('[birthday]: Scheduled job failed', error);
  expect(getDiscordClient).not.toHaveBeenCalled();
  expect(endSpan).toHaveBeenCalledOnce();
  expect(disconnectDb).toHaveBeenCalledOnce();
  expect(shutdownTelemetry).toHaveBeenCalledOnce();
});
