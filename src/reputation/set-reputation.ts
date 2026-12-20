import { type GuildMember, MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { getOrCreateUsers } from '../member/utils';
import { isAdmin, isModerator } from '../shared/discord/permission';
import type { SlashCommandHandler, Subcommand } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { updateRep } from './utils';

const data = new SlashCommandSubcommandBuilder()
  .setName('set')
  .setDescription('ADMIN COMMAND. Set a rep number for a user')
  .addUserOption((option) => option.setName('user').setDescription('A user to set rep').setRequired(true))
  .addIntegerOption((option) => option.setName('rep').setDescription('The rep number to set for the user').setRequired(true).setMinValue(0));

const setRepForUser = async (authorId: string, targetId: string, repNumber: number) => {
  // One upsert returns both rows in arbitrary order, so match them by id rather than position.
  const rows = await getOrCreateUsers([authorId, targetId]);
  const authorUser = rows.find(({ id }) => id === authorId);
  const targetUser = rows.find(({ id }) => id === targetId);
  if (!authorUser || !targetUser) throw new Error('Upserted users missing from result');

  const updated = await updateRep({
    fromUserId: authorUser.id,
    toUserId: targetUser.id,
    adjustment: { reputation: { set: repNumber } },
  });
  if (!updated) throw new Error('Rep set matched no user row');
  return updated;
};

export const execute: SlashCommandHandler = async (interaction) => {
  const guildMember = interaction.member as GuildMember;
  if (!isAdmin(guildMember) && !isModerator(guildMember)) {
    logger.info(`[set-reputation]: ${guildMember.user.tag} doesn't have enough permission to run this command.`);
    await interaction.reply({ content: "You don't have enough permission to run this command.", flags: MessageFlags.Ephemeral });
    return;
  }

  const repNumber = interaction.options.getInteger('rep', true);
  const discordUser = interaction.options.getUser('user', true);
  const author = interaction.member!.user;
  logger.info(`[set-reputation]: ${guildMember.user.tag} is setting ${discordUser.tag}'s rep to ${repNumber}`);

  const op = await Result.safe(setRepForUser(author.id, discordUser.id, repNumber));
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-rep-set-failed');
    logger.error('[set-reputation]: Error while setting reputation', op.unwrapErr());
    await interaction.reply({ content: 'Cannot set reputation. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  const updatedUser = op.unwrap();

  setSpanAttributes({ 'bot.rep.actor_user_id': author.id, 'bot.rep.target_user_id': discordUser.id, 'bot.rep.new_value': updatedUser.reputation });
  const receiver = interaction.guild?.members.cache.get(discordUser.id);
  const setter = interaction.guild?.members.cache.get(author.id);
  await interaction.reply(
    `${setter?.displayName} just set ${receiver?.displayName}'s rep to ${repNumber}.\n${receiver?.displayName} → ${updatedUser.reputation} reps`
  );
};

const command: Subcommand = {
  data,
  execute,
};

export default command;
