import { getHoneypotChannelId, handleHoneypotTrigger } from './moderation/honeypot';
import { thankUserInMessage } from './reputation/give-reputation';
import type { CommandConfig } from './shared/discord/message-processor';

export const getConfigs = (): CommandConfig => {
  return {
    honeypot: {
      getChannelId: getHoneypotChannelId,
      handleTrigger: handleHoneypotTrigger,
    },
    keywordMatchCommands: [
      {
        matchers: [
          'thank',
          'thanks',
          'cảm ơn',
          'cám ơn',
          'happy birthday',
          'hpbd',
          'chúc mừng sinh nhật',
          'xia xia',
          'arigato',
          'komawo',
          'kamsahamnida',
          'gracias',
          'merci',
          'congratulations',
          'congrats',
          'congratz',
        ],
        fn: thankUserInMessage,
      },
    ],
  };
};
