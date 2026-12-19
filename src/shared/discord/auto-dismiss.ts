import { context } from '@opentelemetry/api';
import { DiscordAPIError, RESTJSONErrorCodes, type ButtonInteraction, type ChatInputCommandInteraction, type ModalSubmitInteraction } from 'discord.js';

import { logger } from '../telemetry/logger';
import { recordSpanError, setSpanAttributes, tracer } from '../telemetry/tracer';

type DismissibleReply = Pick<ChatInputCommandInteraction | ModalSubmitInteraction | ButtonInteraction, 'deleteReply'>;

export const autoDismiss = (interaction: DismissibleReply, delayMs: number, messageId = '@original'): void => {
  const parent = context.active();
  setTimeout(
    () =>
      tracer.startActiveSpan('autoDismiss.deleteReply', {}, parent, async (span) => {
        try {
          await interaction.deleteReply(messageId);
          setSpanAttributes({ 'bot.autodismiss.success': true });
        } catch (error) {
          if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMessage) return;
          recordSpanError(new Error('Could not delete interaction reply'), 'err-auto-dismiss-delete-failed');
          setSpanAttributes({ 'bot.autodismiss.success': false, 'bot.autodismiss.reason': 'delete-failed' });
          logger.warn('[auto-dismiss]: Could not delete interaction reply', { code: error instanceof DiscordAPIError ? error.code : undefined });
        } finally {
          span.end();
        }
      }),
    delayMs
  ).unref();
};
