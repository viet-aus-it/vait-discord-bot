import { DiscordAPIError, RESTJSONErrorCodes, type ButtonInteraction, type ChatInputCommandInteraction, type ModalSubmitInteraction } from 'discord.js';

import { logger } from './logger';

type DismissibleReply = Pick<ChatInputCommandInteraction | ModalSubmitInteraction | ButtonInteraction, 'deleteReply'>;

export function autoDismiss(interaction: DismissibleReply, delayMs: number, messageId = '@original'): void {
  setTimeout(async () => {
    try {
      await interaction.deleteReply(messageId);
    } catch (error) {
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownMessage) return;
      logger.warn('[auto-dismiss]: Could not delete interaction reply', { code: error instanceof DiscordAPIError ? error.code : undefined });
    }
  }, delayMs).unref();
}
