import { DiscordAPIError, RESTJSONErrorCodes } from 'discord.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { autoDismiss } from './auto-dismiss';
import { logger } from './logger';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('deletes the reply once after the delay without keeping Node running', async () => {
  const timeout = vi.spyOn(globalThis, 'setTimeout');
  const deleteReply = vi.fn().mockResolvedValue(undefined);
  autoDismiss({ deleteReply }, 5_000);
  expect(timeout.mock.results[0].value.hasRef()).toBe(false);
  await vi.advanceTimersByTimeAsync(4_999);
  expect(deleteReply).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(deleteReply).toHaveBeenCalledExactlyOnceWith('@original');
});

it('ignores an already-deleted reply and logs other failures', async () => {
  const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
  const error = new DiscordAPIError(
    { message: 'Unknown Message', code: RESTJSONErrorCodes.UnknownMessage },
    RESTJSONErrorCodes.UnknownMessage,
    404,
    'DELETE',
    'https://discord.com/api',
    {}
  );
  autoDismiss({ deleteReply: vi.fn().mockRejectedValue(error) }, 1_000);
  await vi.advanceTimersByTimeAsync(1_000);
  expect(warn).not.toHaveBeenCalled();
  autoDismiss({ deleteReply: vi.fn().mockRejectedValue(new Error('Network error')) }, 1_000);
  await vi.advanceTimersByTimeAsync(1_000);
  expect(warn).toHaveBeenCalledOnce();
});
