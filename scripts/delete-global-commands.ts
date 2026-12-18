import { Result } from 'oxide.ts';

import { deployGlobalCommands } from '../src/shared/discord/deploy-command';
import { loadEnv } from '../src/shared/lib/load-env';
import { logger } from '../src/shared/telemetry/logger';

const deploy = async () => {
  const env = loadEnv();

  logger.info('[delete-global-commands]: Deleting global commands');
  const op = await Result.safe(
    deployGlobalCommands([], {
      token: env.TOKEN,
      clientId: env.CLIENT_ID,
    })
  );
  if (op.isOk()) {
    logger.info('[delete-global-commands]: Global commands deleted successfully');
    process.exit(0);
  }

  logger.error('[delete-global-commands]: Cannot delete global commands', op.unwrapErr());
  process.exit(1);
};

void deploy();
