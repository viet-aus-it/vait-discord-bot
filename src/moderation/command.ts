import { type GuildMember, InteractionContextType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import type { SlashCommand, SlashCommandHandler } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';

const data = new SlashCommandBuilder()
  .setName('removeuserbyrole')
  .setDescription('Remove all users with a specific role from thread')
  .addRoleOption((option) => option.setName('name').setDescription('Tag a role to remove the list of matching users').setRequired(true))
  .setContexts(InteractionContextType.Guild)
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels);

export const execute: SlashCommandHandler = async (interaction) => {
  const guildMember = interaction.member as GuildMember;
  const channel = interaction.channel;
  if (!channel?.isThread()) {
    logger.info(`[remove-user-by-role]: ${guildMember.user.tag} tried to remove all users with role from entire channel.`);
    await interaction.reply({ content: "You can't remove all users from entire channel. This command only works in a thread.", flags: MessageFlags.Ephemeral });
    return;
  }

  logger.info(`[remove-user-by-role]: ${guildMember.user.tag} is removing all users with role from thread ${channel.id}.`);
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const role = interaction.options.getRole('name', true);
  const op = await Result.safe(
    (async () => {
      const members = await channel.members.fetch({ withMember: true });
      const matched = members.filter((user) => user.guildMember?.roles.cache.some((r) => r.id === role.id));
      await Promise.all(matched.map((user) => channel.members.remove(user.id)));
      return matched;
    })()
  );
  if (op.isErr()) {
    recordSpanError(op.unwrapErr(), 'err-moderate-remove-users-failed');
    setSpanAttributes({ 'bot.moderate.success': false, 'bot.moderate.reason': 'remove-users' });
    logger.error('[remove-user-by-role]: Error while removing users from thread', op.unwrapErr());
    await interaction.editReply('Cannot remove users. Please try again later.');
    return;
  }

  const memberList = op.unwrap();
  setSpanAttributes({ 'bot.moderate.success': true, 'bot.moderate.role_id': role.id, 'bot.moderate.members_removed': memberList.size });
  logger.info(`[remove-user-by-role]: Removed ${memberList.size} users from thread ${channel.id}.`);
  await interaction.editReply('Done');
};

const command: SlashCommand = {
  data,
  execute,
};

export default command;
