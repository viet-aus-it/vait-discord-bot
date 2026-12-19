import type { Span } from '@opentelemetry/api';
import type { ThreadChannel } from 'discord.js';
import { Result } from 'oxide.ts';

import { listAllThreads } from '../src/autobump/utils';
import { getDiscordClient } from '../src/shared/discord/client';
import { loadEnv } from '../src/shared/lib/load-env';
import { logger } from '../src/shared/telemetry/logger';
import { recordSpanError, setSpanAttributes, tracer } from '../src/shared/telemetry/tracer';
import { shutdownTelemetry } from './telemetry';

const DEFAULT_AUTOBUMP_MESSAGE = '👋 Thread auto-bumped to keep it active!';

interface AutobumpJobResult {
  threadId: string;
  success: boolean;
}

const performBump = async (thread: ThreadChannel, clientId?: string) => {
  const messages = await thread.messages.fetch({ limit: 100 });

  await thread.setArchived(false);

  if (clientId) {
    const botMessages = messages.filter((m) => m.author.bot && m.author.id === clientId);

    if (botMessages.size === 0) {
      setSpanAttributes({ 'bot.autobump.success': false, 'bot.autobump.reason': 'no-bot-message' });
      logger.warn(`[autobump]: No existing bot message found in thread ${thread.id}`);
    } else {
      await Promise.all(botMessages.map((m) => m.delete()));
    }
  }

  await thread.send(DEFAULT_AUTOBUMP_MESSAGE);
};

const bumpThread = async (thread: ThreadChannel, clientId?: string): Promise<boolean> => {
  const op = await Result.safe(performBump(thread, clientId));
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-autobump-bump-failed');
    setSpanAttributes({ 'bot.autobump.success': false, 'bot.autobump.reason': 'bump' });
    logger.error(`[autobump]: Failed to bump thread ${thread.id}`, op.unwrapErr());
    return false;
  }
  return true;
};

const handleAutobump = async (span: Span, token: string) => {
  const settings = await Result.safe(listAllThreads());
  if (settings.isErr()) {
    recordSpanError(settings.unwrapErr(), 'err-autobump-list-failed');
    setSpanAttributes({ 'bot.autobump.success': false, 'bot.autobump.reason': 'list-threads' });
    logger.error('[autobump]: Cannot retrieve autobump thread lists', settings.unwrapErr());
    return 1;
  }

  const data = settings.unwrap();
  if (data.length === 0) {
    logger.info('[autobump]: No autobump threads settings found');
    return 0;
  }

  span.setAttribute(
    'bot.autobump.thread_count',
    data.reduce((sum, d) => sum + d.autobumpThreads.length, 0)
  );

  const client = await getDiscordClient({ token });
  const clientId = client.user?.id;

  const jobs = await data.reduce(async (accumulator, { guildId, autobumpThreads }) => {
    const guild = client.guilds.cache.find((g) => g.available && g.id === guildId);
    if (!guild) {
      logger.info(`[autobump]: Cannot find guild ${guildId} for autobump`);
      return accumulator;
    }

    const prev = await accumulator;
    logger.info(`[autobump]: Bumping ${autobumpThreads.length} threads in guild ${guild.name} (${guild.id})`);
    const bumpPromises = autobumpThreads.map(async (id) => {
      // A deleted thread rejects with Unknown Channel; isolate it so one stale id cannot abort every other thread and guild.
      const fetched = await Result.safe(guild.channels.fetch(id));
      if (fetched.isErr()) {
        recordSpanError(fetched.unwrapErr(), 'err-autobump-fetch-failed');
        setSpanAttributes({ 'bot.autobump.success': false, 'bot.autobump.reason': 'fetch-thread' });
        logger.error(`[autobump]: Cannot fetch channel ${id}`, fetched.unwrapErr());
        return { threadId: id, success: false };
      }
      const thread = fetched.unwrap();
      if (!thread?.isThread()) {
        setSpanAttributes({ 'bot.autobump.success': false, 'bot.autobump.reason': 'not-a-thread' });
        logger.warn(`[autobump]: Channel ${id} is not a thread`);
        return { threadId: id, success: false };
      }
      const success = await bumpThread(thread, clientId);
      return { threadId: id, success };
    });
    const results = await Promise.all(bumpPromises);
    logger.info(`[autobump]: Bumped ${results.filter((r) => r.success).length} threads in guild ${guild.name} (${guild.id})`);
    return [...prev, ...results];
  }, Promise.resolve<AutobumpJobResult[]>([]));

  logger.info(`[autobump]: Thread autobump complete. Jobs: ${jobs.length}`);
  setSpanAttributes({ 'bot.autobump.success': jobs.every((j) => j.success) });
  return 0;
};

const autobump = async () => {
  const env = loadEnv();
  logger.info('AUTOBUMPING THREADS');

  const result = await tracer.startActiveSpan('autobump', async (span) => {
    const op = await Result.safe(handleAutobump(span, env.TOKEN));
    span.end();
    return op;
  });

  const exitCode = result.unwrapOr(1);
  await shutdownTelemetry();
  process.exit(exitCode);
};

void autobump();
