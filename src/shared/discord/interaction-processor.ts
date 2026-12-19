import type { Span } from '@opentelemetry/api';
import { type Interaction, InteractionType } from 'discord.js';
import { Result } from 'oxide.ts';

import { logger } from '../telemetry/logger';
import { recordSpanError, setSpanAttributes, tracer } from '../telemetry/tracer';
import type { ContextMenuCommand } from './context-menu-command';
import type { SlashCommand } from './slash-command';

interface InteractionCommands {
  slashCommands: SlashCommand[];
  contextMenuCommands: ContextMenuCommand[];
}

const handleInteraction = async (interaction: Interaction, span: Span, commands: InteractionCommands) => {
  if (interaction.guildId) span.setAttribute('discord.guild.id', interaction.guildId);
  if (interaction.channelId) span.setAttribute('discord.channel.id', interaction.channelId);
  span.setAttribute('enduser.id', interaction.user.id);

  const isCommand = interaction.isChatInputCommand();
  if (isCommand) {
    const { commandName } = interaction;
    span.setAttributes({ 'bot.command.name': commandName, 'discord.interaction.type': 'chatInputCommand' });
    logger.info(`[process-interaction]: RECEIVED COMMAND. COMMAND: ${commandName}`);
    const command = commands.slashCommands.find((cmd) => cmd.data.name === commandName);
    if (!command) {
      logger.info(`[process-interaction]: COMMAND NOT FOUND: ${commandName}. Exiting...`);
      return;
    }

    const op = await Result.safe(command.execute(interaction));
    if (op.isErr()) {
      setSpanAttributes({ 'bot.processor.success': false, 'bot.processor.reason': `command-${commandName}-failed` });
      recordSpanError(op.unwrapErr(), `err-command-${commandName}-failed`);
      logger.error(`[process-interaction]: ERROR HANDLING COMMAND: ${commandName}`, op.unwrapErr());
      return;
    }

    logger.info(`[process-interaction]: COMMAND HANDLED SUCCESSFULLY: ${commandName}`);
    setSpanAttributes({ 'bot.processor.success': true });
    return;
  }

  const isContextMenuCommand = interaction.isContextMenuCommand();
  if (isContextMenuCommand) {
    const { commandName } = interaction;
    span.setAttributes({ 'bot.command.name': commandName, 'discord.interaction.type': 'contextMenuCommand' });
    logger.info(`[process-interaction]: RECEIVED CONTEXT MENU COMMAND. COMMAND: ${commandName}`);
    const command = commands.contextMenuCommands.find((cmd) => cmd.data.name === commandName);
    if (!command) {
      logger.info(`[process-interaction]: CONTEXT MENU COMMAND NOT FOUND: ${commandName}. Exiting...`);
      return;
    }

    const op = await Result.safe(command.execute(interaction));
    if (op.isErr()) {
      setSpanAttributes({ 'bot.processor.success': false, 'bot.processor.reason': `contextmenu-${commandName}-failed` });
      recordSpanError(op.unwrapErr(), `err-contextmenu-${commandName}-failed`);
      logger.error(`[process-interaction]: ERROR HANDLING CONTEXT MENU COMMAND: ${commandName}`, op.unwrapErr());
      return;
    }

    logger.info(`[process-interaction]: CONTEXT MENU COMMAND HANDLED SUCCESSFULLY: ${commandName}`);
    setSpanAttributes({ 'bot.processor.success': true });
    return;
  }

  const isAutocomplete = interaction.type === InteractionType.ApplicationCommandAutocomplete;
  if (isAutocomplete) {
    const { commandName } = interaction;
    span.setAttributes({ 'bot.command.name': commandName, 'discord.interaction.type': 'autocomplete' });
    logger.info(`[process-interaction]: RECEIVED AUTOCOMPLETE. COMMAND: ${commandName}`);
    const command = commands.slashCommands.find((cmd) => cmd.data.name === commandName);
    if (!command || !command.autocomplete) {
      logger.info(`[process-interaction]: COMMAND AUTOCOMPLETE NOT FOUND: ${commandName}. Exiting...`);
      return;
    }

    const op = await Result.safe(command.autocomplete(interaction));
    if (op.isErr()) {
      setSpanAttributes({ 'bot.processor.success': false, 'bot.processor.reason': `autocomplete-${commandName}-failed` });
      recordSpanError(op.unwrapErr(), `err-autocomplete-${commandName}-failed`);
      logger.error(`[process-interaction]: ERROR HANDLING AUTOCOMPLETE: ${commandName}`, op.unwrapErr());
      return;
    }

    logger.info(`[process-interaction]: AUTOCOMPLETE HANDLED SUCCESSFULLY: ${commandName}`);
    setSpanAttributes({ 'bot.processor.success': true });
    return;
  }

  logger.info(`[process-interaction]: INTERACTION TYPE NOT RECOGNIZED. TYPE: ${interaction.type}`);
};

export const processInteraction = async (interaction: Interaction, commands: InteractionCommands): Promise<void> => {
  return tracer.startActiveSpan('processInteraction', async (span) => {
    const op = await Result.safe(handleInteraction(interaction, span, commands));
    if (op.isErr()) {
      setSpanAttributes({ 'bot.processor.success': false, 'bot.processor.reason': 'interaction-handler-failed' });
      recordSpanError(op.unwrapErr(), 'err-interaction-handler-failed');
      logger.error('[process-interaction]: UNEXPECTED HANDLER ERROR', op.unwrapErr());
    } else {
      setSpanAttributes({ 'bot.processor.success': true });
    }
    span.end();
  });
};
