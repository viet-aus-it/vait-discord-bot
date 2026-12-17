import { type ChatInputCommandInteraction, type GuildMember, MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';

import { logger } from '../../utils/logger';
import { isAdmin, isModerator } from '../../utils/permission';
import { setSpanAttributes } from '../../utils/tracer';
import type { Subcommand } from '../builder';
import { getOrCreateUser, updateRep } from './utils';

const data = new SlashCommandSubcommandBuilder()
  .setName('set')
  .setDescription('ADMIN COMMAND. Set a rep number for a user')
  .addUserOption((option) => option.setName('user').setDescription('A user to set rep').setRequired(true))
  .addIntegerOption((option) => option.setName('rep').setDescription('The rep number to set for the user').setRequired(true).setMinValue(0));

export const setReputation = async (interaction: ChatInputCommandInteraction) => {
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

  const authorUser = await getOrCreateUser(author.id);
  const user = await getOrCreateUser(discordUser.id);
  const updatedUser = await updateRep({
    fromUserId: authorUser.id,
    toUserId: user.id,
    adjustment: { reputation: { set: repNumber } },
  });

  setSpanAttributes({ 'bot.rep.actor_user_id': author.id, 'bot.rep.target_user_id': discordUser.id, 'bot.rep.new_value': updatedUser.reputation });
  const receiver = interaction.guild?.members.cache.get(discordUser.id);
  const setter = interaction.guild?.members.cache.get(author.id);
  await interaction.reply(
    `${setter?.displayName} just set ${receiver?.displayName}'s rep to ${repNumber}.\n${receiver?.displayName} → ${updatedUser.reputation} reps`
  );
};

const command: Subcommand = {
  data,
  execute: setReputation,
};

export default command;
