import { MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { getRepLeaderboard } from './utils';

export const DEFAULT_LEADERBOARD = 10;
export const MAX_LEADERBOARD = 25;

const data = new SlashCommandSubcommandBuilder()
  .setName('leaderboard')
  .setDescription('Show rep leaderboard')
  .addNumberOption((option) =>
    option.setName('size').setDescription(`Number of users to show. Default: ${DEFAULT_LEADERBOARD}. Max: ${MAX_LEADERBOARD}`).setRequired(false)
  );

export const buildRepLeaderboard = (
  records: {
    username: string;
    reputation: number;
  }[]
) => {
  const repLength = Math.max(...records.map((record) => String(record.reputation).length), 'rep'.length);
  const usernameLength = Math.max(...records.map((record) => record.username.length), 'nickname'.length);
  const titleString = `${'#'.padStart(2, ' ')} ${'username'.padStart(usernameLength, ' ')} ${'rep'.padStart(repLength, ' ')}\n`;
  return records.reduce((accum, { username, reputation }, currentIndex) => {
    const position = String(currentIndex + 1).padStart(2, ' ');
    const paddedUsername = username.padStart(usernameLength, ' ');
    const repString = String(reputation).padStart(repLength, ' ');
    return `${accum}${position} ${paddedUsername} ${repString}\n`;
  }, titleString);
};

export const execute: SlashCommandHandler = async (interaction) => {
  const size = interaction.options.getNumber('size', false) ?? DEFAULT_LEADERBOARD;
  if (size > MAX_LEADERBOARD) {
    logger.info('[rep-leaderboard]: size is too big', size);
    await interaction.reply({ content: `The size is too big. Max is ${MAX_LEADERBOARD}`, flags: MessageFlags.Ephemeral });
    return;
  }

  const recordsOp = await Result.safe(getRepLeaderboard(size));
  if (recordsOp.isErr()) {
    recordSpanError(recordsOp.unwrapErr(), 'err-rep-leaderboard-failed');
    setSpanAttributes({ 'bot.rep.success': false, 'bot.rep.reason': 'fetch-leaderboard' });
    logger.error('[rep-leaderboard]: Error while getting leaderboard', recordsOp.unwrapErr());
    await interaction.reply({ content: 'Cannot get the leaderboard. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  const records = recordsOp.unwrap();
  setSpanAttributes({ 'bot.rep.leaderboard_size': size, 'bot.rep.result_count': records.length });
  if (records.length === 0) {
    logger.info('[rep-leaderboard]: no one has rep in this server.');
    await interaction.reply('No one has rep to be on the leaderboard, yet.');
    return;
  }

  logger.info('[rep-leaderboard]: got top leaderboard');
  const guild = interaction.guild!;
  const membersOp = await Result.safe(
    guild.members.fetch({
      user: records.map((r) => r.id),
    })
  );
  if (membersOp.isErr()) {
    recordSpanError(membersOp.unwrapErr(), 'err-rep-leaderboard-failed');
    setSpanAttributes({ 'bot.rep.success': false, 'bot.rep.reason': 'fetch-members' });
    logger.error('[rep-leaderboard]: Error while fetching guild members', membersOp.unwrapErr());
    await interaction.reply({ content: 'Cannot get the leaderboard. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  const guildMembers = membersOp.unwrap();
  const mergeRecords = records.map((r) => {
    const member = guildMembers.get(r.id);
    if (!member) {
      return {
        ...r,
        username: String(r.id),
      };
    }

    const { nickname, displayName } = member;
    return {
      ...r,
      username: nickname || displayName,
    };
  });

  logger.info('[rep-leaderboard]: building leaderboard');
  const body = buildRepLeaderboard(mergeRecords);
  logger.info('[rep-leaderboard]: Sending leaderboard back');
  setSpanAttributes({ 'bot.rep.success': true });
  await interaction.reply(`\`\`\`\n${body}\`\`\``);
};

const subcommand: Subcommand = {
  data,
  execute,
};

export default subcommand;
