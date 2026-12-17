import { differenceInMinutes, format } from 'date-fns';
import { InteractionContextType, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { DAY_MONTH_YEAR_HOUR_MINUTE_FORMAT } from '../../utils/date';
import { logger } from '../../utils/logger';
import { recordSpanError, setSpanAttributes } from '../../utils/tracer';
import type { SlashCommand, SlashCommandHandler } from '../builder';
import type { AocLeaderboard as AocLeaderboardSchema } from './schema';
import { fetchAndSaveLeaderboard, getAocSettings, getSavedLeaderboard } from './utils';

export const DEFAULT_LEADERBOARD = 10;

const data = new SlashCommandBuilder()
  .setName('aoc-leaderboard')
  .setDescription("Fetch advent of code leaderboard. Will get current year, or the previous one if it isn't Dec yet.")
  .setContexts(InteractionContextType.Guild);

export function getAocYear(): number {
  const DECEMBER = 11;
  const date = new Date();
  const month = date.getMonth();
  const year = date.getFullYear();
  if (month < DECEMBER) {
    return year - 1;
  }

  return year;
}

export function formatLeaderboard({ result: leaderboard, updatedAt }: { result: unknown; updatedAt: string | Date }): string {
  const memberScores = Object.values((leaderboard as AocLeaderboardSchema).members)
    .sort((prev, next) => next.local_score - prev.local_score)
    .slice(0, DEFAULT_LEADERBOARD);

  const nameLength = Math.max(...memberScores.map((m) => m.name.length));
  const scoreLength = Math.max(...memberScores.map((m) => m.local_score.toString().length));
  const titleString = `${'#'.padStart(2, ' ')} ${'name'.padStart(nameLength, ' ')} ${'score'.padStart(scoreLength, ' ')}\n`;

  const board = memberScores.reduce((accum, { name, local_score: score }, currentIndex) => {
    const position = (currentIndex + 1).toString().padStart(2, ' ');
    const paddedName = name.padStart(nameLength, ' ');
    const paddedScore = score.toString().padStart(scoreLength, ' ');
    return `${accum}${position} ${paddedName} ${paddedScore}\n`;
  }, titleString);

  const timestamp = format(updatedAt, DAY_MONTH_YEAR_HOUR_MINUTE_FORMAT);

  return `\`\`\`
${board}

Last updated at: ${timestamp}
\`\`\``;
}

export const execute: SlashCommandHandler = async (interaction) => {
  await interaction.deferReply();

  const guildId = interaction.guildId!;

  const getSavedleaderboardOp = await Result.safe(getSavedLeaderboard(guildId));
  if (getSavedleaderboardOp.isErr()) {
    recordSpanError(getSavedleaderboardOp.unwrapErr(), 'err-aoc-saved-leaderboard-fetch-failed');
    logger.error('[get-aoc-leaderboard]: Error connecting to the database', getSavedleaderboardOp.unwrapErr());
    // Deferred reply ephemerality is fixed at defer time, so errors are deleted and re-sent as ephemeral follow-ups.
    await interaction.deleteReply();
    await interaction.followUp({ content: 'ERROR: Error connecting to the database', flags: MessageFlags.Ephemeral });
    return;
  }

  const savedResult = getSavedleaderboardOp.unwrap();
  if (savedResult && differenceInMinutes(new Date(), savedResult.updatedAt) <= 15) {
    setSpanAttributes({ 'bot.aoc.cached': true });
    logger.info('[get-aoc-leaderboard]: Returning saved leaderboard data');
    const formattedLeaderboard = formatLeaderboard(savedResult);
    await interaction.editReply(formattedLeaderboard);
    return;
  }

  logger.info('[get-aoc-leaderboard]: Cannot find saved leaderboard, fetching new results');

  const settingsOp = await Result.safe(getAocSettings(guildId));
  if (settingsOp.isErr()) {
    recordSpanError(settingsOp.unwrapErr(), 'err-aoc-settings-fetch-failed');
    logger.error('[get-aoc-leaderboard]: Error getting AOC settings', settingsOp.unwrapErr());
    await interaction.deleteReply();
    await interaction.followUp({ content: 'ERROR: Error getting AOC settings', flags: MessageFlags.Ephemeral });
    return;
  }

  const settings = settingsOp.unwrap();
  if (!settings || !settings.aocKey || !settings.aocLeaderboardId) {
    logger.warn('[get-aoc-leaderboard]: Server is not configured to get AOC results! Missing Key and/or Leaderboard ID.');
    await interaction.deleteReply();
    await interaction.followUp({
      content: 'ERROR: Server is not configured to get AOC results! Missing Key and/or Leaderboard ID.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const year = getAocYear();
  const fetchAndSaveOp = await Result.safe(fetchAndSaveLeaderboard(year, settings));
  if (fetchAndSaveOp.isErr()) {
    recordSpanError(fetchAndSaveOp.unwrapErr(), 'err-aoc-leaderboard-fetch-failed');
    logger.error('[get-aoc-leaderboard]: Error fetching and/or saving new leaderboard result', fetchAndSaveOp.unwrapErr());
    await interaction.deleteReply();
    await interaction.followUp({ content: 'ERROR: Error fetching and/or saving new leaderboard result', flags: MessageFlags.Ephemeral });
    return;
  }

  const leaderboardData = fetchAndSaveOp.unwrap();
  setSpanAttributes({ 'bot.aoc.cached': false });
  const message = formatLeaderboard(leaderboardData);
  await interaction.editReply(message);
};

const command: SlashCommand = {
  data,
  execute,
};

export default command;
