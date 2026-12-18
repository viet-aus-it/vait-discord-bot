import type { CommandConfig } from './shared/discord/message-processor';
import { thankUserInMessage } from './slash-commands/reputation/give-reputation';

export const getConfigs = (): CommandConfig => {
  return {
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
