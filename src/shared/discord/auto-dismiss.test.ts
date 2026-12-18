import { ROOT_CONTEXT, SpanStatusCode, trace, type Span } from '@opentelemetry/api';
import { DiscordAPIError, RESTJSONErrorCodes } from 'discord.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { logger } from '../telemetry/logger';
import { tracer } from '../telemetry/tracer';
import { autoDismiss } from './auto-dismiss';

describe('autoDismiss', () => {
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

  it('ignores an already-deleted reply', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
    const activeSpan = vi.spyOn(trace, 'getActiveSpan');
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
    expect(activeSpan).not.toHaveBeenCalled();
  });

  it('traces and logs unexpected deletion failures without recording raw exception text', async () => {
    const span = mockDeep<Span>();
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
    vi.spyOn(trace, 'getActiveSpan').mockReturnValue(span);
    const start = vi.spyOn(tracer, 'startActiveSpan').mockImplementation((_name, _options, _context, callback) => callback(span));
    autoDismiss({ deleteReply: vi.fn().mockRejectedValue(new Error('A private request URL')) }, 1_000);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(start).toHaveBeenCalledWith('autoDismiss.deleteReply', {}, ROOT_CONTEXT, expect.any(Function));
    expect(span.setStatus).toHaveBeenCalledWith({ code: SpanStatusCode.ERROR, message: 'Error: Could not delete interaction reply' });
    expect(span.setAttribute).toHaveBeenCalledWith('error.type', 'err-auto-dismiss-delete-failed');
    expect(span.end).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledOnce();
  });
});
