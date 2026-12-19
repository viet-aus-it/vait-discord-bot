import { context, ROOT_CONTEXT } from '@opentelemetry/api';
import { Events } from 'discord.js';
import { Result } from 'oxide.ts';

import { contextMenuCommands as contextMenuCommandList, slashCommands as slashCommandList } from '../src/commands';
import { getConfigs } from '../src/config';
import { loadHoneypotChannels } from '../src/moderation/honeypot';
import { getDiscordClient } from '../src/shared/discord/client';
import { type DiscordRequestConfig, deployGlobalCommands } from '../src/shared/discord/deploy-command';
import { processInteraction } from '../src/shared/discord/interaction-processor';
import { processMessage } from '../src/shared/discord/message-processor';
import { type ConfigSchema, loadEnv } from '../src/shared/lib/load-env';
import { logger } from '../src/shared/telemetry/logger';
import { recordSpanError, setSpanAttributes, tracer } from '../src/shared/telemetry/tracer';
import { shutdownTelemetry } from './telemetry';

const handleDeployCommands = async ({ token, clientId }: Omit<DiscordRequestConfig, 'guildId'>) => {
  logger.info('[deploy-commands]: Deploying global commands in production mode');
  const commands = [...slashCommandList, ...contextMenuCommandList];
  const op = await Result.safe(deployGlobalCommands(commands, { token, clientId }));
  if (op.isErr()) {
    setSpanAttributes({ 'bot.bootstrap.success': false, 'bot.bootstrap.reason': 'deploy-global-commands' });
    recordSpanError(op.unwrapErr(), 'err-deploy-commands-failed');
    logger.error('[deploy-commands]: Cannot deploy global commands', op.unwrapErr());
    return 1;
  }

  logger.info('[deploy-commands]: Successfully deployed global commands');
  setSpanAttributes({ 'bot.bootstrap.success': true });
  return 0;
};

const deployCommands = async ({ token, clientId, nodeEnv }: Omit<DiscordRequestConfig, 'guildId'> & { nodeEnv: ConfigSchema['NODE_ENV'] }) => {
  if (nodeEnv !== 'production') {
    logger.info('[deploy-commands]: Skipping command deployment in development mode');
    return;
  }

  const result = await tracer.startActiveSpan('deployCommands', async (span) => {
    const op = await Result.safe(handleDeployCommands({ token, clientId }));
    span.end();
    return op;
  });

  if (result.isOk() && result.unwrap() === 1) process.exit(1);
  if (result.isErr()) process.exit(1);
};

const handleLoadHoneypots = async () => {
  const op = await Result.safe(loadHoneypotChannels());
  if (op.isErr()) {
    setSpanAttributes({ 'bot.bootstrap.success': false, 'bot.bootstrap.reason': 'load-honeypots' });
    recordSpanError(op.unwrapErr(), 'err-load-honeypots-failed');
    logger.error('[honeypot]: Failed to load honeypot channels', op.unwrapErr());
    return;
  }
  setSpanAttributes({ 'bot.bootstrap.success': true, 'bot.honeypot.channel_count': op.unwrap() });
};

const loadHoneypots = async () => {
  return tracer.startActiveSpan('loadHoneypots', async (span) => {
    await Result.safe(handleLoadHoneypots());
    span.end();
  });
};

const main = async () => {
  const env = loadEnv();
  logger.info('[main]: STARTING BOT');

  const client = await getDiscordClient({ token: env.TOKEN });

  if (!client.user) throw new Error('Something went wrong!');
  logger.info(`[main]: Logged in as ${client.user.tag}!`);

  await deployCommands({ token: env.TOKEN, clientId: client.user.id, nodeEnv: env.NODE_ENV });

  await loadHoneypots();

  const configs = getConfigs();
  client.on(Events.MessageCreate, (msg) => {
    // Only guild intents are enabled, so this never drops a message in practice.
    if (!msg.inGuild()) return;
    return context.with(ROOT_CONTEXT, () => processMessage(msg, configs));
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    return context.with(ROOT_CONTEXT, () => processInteraction(interaction, { slashCommands: slashCommandList, contextMenuCommands: contextMenuCommandList }));
  });
};

const registerFatalHandlers = () => {
  process.on('uncaughtException', async (error) => {
    tracer.startActiveSpan('fatal-uncaught-exception', (span) => {
      setSpanAttributes({ 'bot.process.success': false, 'bot.process.reason': 'uncaught-exception' });
      recordSpanError(error, 'err-uncaught-exception');
      span.end();
    });
    logger.error('[main]: Fatal uncaught exception', error);
    await Result.safe(shutdownTelemetry());
    process.exit(1);
  });

  process.on('unhandledRejection', async (reason) => {
    tracer.startActiveSpan('fatal-unhandled-rejection', (span) => {
      setSpanAttributes({ 'bot.process.success': false, 'bot.process.reason': 'unhandled-rejection' });
      recordSpanError(reason, 'err-unhandled-rejection');
      span.end();
    });
    logger.error('[main]: Fatal unhandled rejection', reason);
    await Result.safe(shutdownTelemetry());
    process.exit(1);
  });
};

registerFatalHandlers();
void main();
// Flush telemetry before exiting; a failed flush must not escape as an unhandledRejection (exit 1). Docker's stop grace period backstops a hung flush.
process.on('SIGTERM', async () => {
  await Result.safe(shutdownTelemetry());
  process.exit(0);
});
