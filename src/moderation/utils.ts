import { getDbClient } from '../shared/db';

export const listHoneypotSettings = () =>
  getDbClient().query.serverChannelsSettings.findMany({
    where: { honeypotChannel: { isNotNull: true } },
    columns: { guildId: true, honeypotChannel: true },
  });
