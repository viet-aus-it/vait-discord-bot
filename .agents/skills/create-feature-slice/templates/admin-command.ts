// src/feature-name/admin/command.ts: separate top-level command because setDefaultMemberPermissions is per top-level command
import { InteractionContextType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { isAdmin } from '../../shared/discord/permission';
import type { SlashCommand, SlashCommandHandler } from '../../shared/discord/slash-command';
import { logger } from '../../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../../shared/telemetry/tracer';
import setting from './set-setting';

const data = new SlashCommandBuilder()
  .setName('feature-name-admin')
  .setDescription('Administer feature-name')
  .setContexts(InteractionContextType.Guild)
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addSubcommand(setting.data);

const subcommands = [setting];

export const handle: SlashCommandHandler = async (interaction) => {
  // Defence in depth: the builder permission is a default that server admins can override
  if (!interaction.guild || !isAdmin(interaction.inCachedGuild() ? interaction.member : null)) {
    await interaction.reply({ content: 'Administrator permission is required in this server.', flags: MessageFlags.Ephemeral });

    setSpanAttributes({ 'bot.feature_name.success': false, 'bot.feature_name.skip_reason': 'permission_denied' });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const subcommand = subcommands.find(({ data }) => data.name === interaction.options.getSubcommand(true));
  await subcommand?.execute(interaction);
};

export const execute: SlashCommandHandler = async (interaction) => {
  const result = await Result.safe(handle(interaction));
  if (result.isErr()) {
    recordSpanError(result.unwrapErr(), 'err-feature-name-admin-failed');
    logger.error('[feature-name]: Admin command failed', result.unwrapErr());

    if (interaction.deferred) await interaction.editReply('Something went wrong.');
    else if (!interaction.replied) await interaction.reply({ content: 'Something went wrong.', flags: MessageFlags.Ephemeral });
  }
};

const command: SlashCommand = { data, execute };

export default command;
