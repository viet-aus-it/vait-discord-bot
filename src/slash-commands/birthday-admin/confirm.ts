import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, MessageFlags, PermissionFlagsBits, type ChatInputCommandInteraction } from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { isAdmin } from '../../utils/permission';

export async function confirm(interaction: ChatInputCommandInteraction, prompt: string) {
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
  const button = await message
    .awaitMessageComponent({
      componentType: ComponentType.Button,
      time: 60_000,
      filter: (candidate) =>
        candidate.guildId === interaction.guildId && candidate.user.id === interaction.user.id && (candidate.customId === yes || candidate.customId === no),
    })
    .catch(() => null);
  if (!button) {
    await interaction.editReply({ content: 'Confirmation expired.', components: [] });
    return null;
  }
  await button.deferReply({ flags: MessageFlags.Ephemeral });
  await interaction.editReply({ content: 'Confirmation closed.', components: [] });
  const member = await button.guild?.members.fetch({ user: button.user.id, force: true }).catch(() => null);
  if (!isAdmin(member ?? null) || !button.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    await button.editReply('Administrator permission is required.');
    autoDismiss(button, 10_000);
    return null;
  }
  if (button.customId === no) {
    await button.editReply('Cancelled.');
    return null;
  }
  return button;
}
