import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, MessageFlags, PermissionFlagsBits, type ChatInputCommandInteraction } from 'discord.js';
import { Result } from 'oxide.ts';

import { autoDismiss } from '../../shared/discord/auto-dismiss';
import { isAdmin } from '../../shared/discord/permission';
import { logger } from '../../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../../shared/telemetry/tracer';

export const confirm = async (interaction: ChatInputCommandInteraction, prompt: string) => {
  const yes = `birthday-yes:${interaction.id}`;
  const no = `birthday-no:${interaction.id}`;

  const message = await interaction.editReply({
    content: prompt,
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(yes).setLabel('Confirm').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(no).setLabel('Cancel').setStyle(ButtonStyle.Secondary)
      ),
    ],
  });

  const buttonResult = await Result.safe(
    message.awaitMessageComponent({
      componentType: ComponentType.Button,
      time: 60_000,
      filter: (candidate) =>
        candidate.guildId === interaction.guildId && candidate.user.id === interaction.user.id && (candidate.customId === yes || candidate.customId === no),
    })
  );
  // A timeout rejects, which is the expected expiry path rather than a failure.
  if (buttonResult.isErr()) {
    await interaction.editReply({ content: 'Confirmation expired.', components: [] });

    setSpanAttributes({ 'bot.birthday.success': true, 'bot.birthday.skipped': true, 'bot.birthday.skip_reason': 'confirmation-expired' });
    return null;
  }

  const button = buttonResult.unwrap();

  await button.deferReply({ flags: MessageFlags.Ephemeral });
  await interaction.editReply({ content: 'Confirmation closed.', components: [] });

  const memberResult = await Result.safe(button.guild ? button.guild.members.fetch({ user: button.user.id, force: true }) : Promise.resolve(null));
  if (memberResult.isErr()) {
    const error = memberResult.unwrapErr();
    recordSpanError(error, 'err-birthday-confirmation-member-fetch-failed');

    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.reason': 'member-fetch-failed' });

    logger.error('[birthday]: Confirmation member lookup failed', {
      adminId: button.user.id,
      guildId: button.guildId,
      error,
      stack: error instanceof Error ? error.stack : undefined,
    });

    await button.editReply('Could not verify administrator permission. Please try again.');
    return null;
  }

  const member = memberResult.unwrap();
  if (!isAdmin(member ?? null) || !button.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await button.editReply('Administrator permission is required.');

    setSpanAttributes({ 'bot.birthday.success': false, 'bot.birthday.reason': 'permission-denied' });
    autoDismiss(button, 10_000);
    return null;
  }

  if (button.customId === no) {
    await button.editReply('Cancelled.');
    setSpanAttributes({ 'bot.birthday.success': true, 'bot.birthday.skipped': true, 'bot.birthday.skip_reason': 'cancelled' });
    return null;
  }

  setSpanAttributes({ 'bot.birthday.success': true });
  return button;
};
