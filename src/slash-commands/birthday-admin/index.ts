import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  ComponentType,
  InteractionContextType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from 'discord.js';

import { autoDismiss } from '../../utils/auto-dismiss';
import { logger } from '../../utils/logger';
import { isAdmin } from '../../utils/permission';
import { announcementChannel, announcementPayloads, processBirthdayGuild } from '../birthday/announcements';
import { birthdayError, listBirthdays, removeBirthdays, saveSettings, settingsFor, sydney, upcomingDate } from '../birthday/utils';
import type { SlashCommand } from '../builder';

const data = new SlashCommandBuilder()
  .setName('birthday-admin')
  .setDescription('Administer server birthdays')
  .setContexts(InteractionContextType.Guild)
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addSubcommand((s) =>
    s
      .setName('set-channel')
      .setDescription('Set the announcement channel')
      .addChannelOption((o) => o.setName('channel').setDescription('Announcement channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
  )
  .addSubcommand((s) => s.setName('view-channel').setDescription('View the announcement channel'))
  .addSubcommand((s) => s.setName('clear-channel').setDescription('Disable birthday announcements'))
  .addSubcommand((s) =>
    s
      .setName('set-language')
      .setDescription('Set the announcement language')
      .addStringOption((o) =>
        o
          .setName('language')
          .setDescription('Announcement language')
          .setRequired(true)
          .addChoices({ name: 'English', value: 'en' }, { name: 'Vietnamese', value: 'vi' })
      )
  )
  .addSubcommand((s) =>
    s
      .setName('remove')
      .setDescription('Remove a birthday registration')
      .addUserOption((o) => o.setName('user').setDescription('Registration owner').setRequired(true))
  )
  .addSubcommand((s) => s.setName('remove-all').setDescription('Remove all birthday registrations'))
  .addSubcommand((s) => s.setName('stats').setDescription('View birthday statistics and settings'))
  .addSubcommand((s) =>
    s
      .setName('test')
      .setDescription('Preview an announcement privately')
      .addBooleanOption((o) => o.setName('multiple').setDescription('Preview multiple birthdays'))
  )
  .addSubcommand((s) =>
    s
      .setName('run')
      .setDescription('Run today’s birthday announcements')
      .addBooleanOption((o) => o.setName('force').setDescription('Allow resending today’s announcement'))
  );

async function confirm(interaction: ChatInputCommandInteraction, prompt: string) {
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

export const execute: SlashCommand['execute'] = async (interaction) => {
  let response: Pick<ChatInputCommandInteraction, 'editReply' | 'deleteReply'> = interaction;
  let manualRun = false;
  try {
    if (
      !interaction.guild ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ||
      !isAdmin(interaction.inCachedGuild() ? interaction.member : null)
    ) {
      await interaction.reply({ content: 'Administrator permission is required in this server.', flags: MessageFlags.Ephemeral });
      autoDismiss(interaction, 10_000);
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const guild = interaction.guild;
    const sub = interaction.options.getSubcommand();
    const settings = await settingsFor(guild.id);
    const today = sydney(new Date()).date;
    switch (sub) {
      case 'set-channel': {
        const selected = interaction.options.getChannel('channel', true);
        if (
          selected.type !== ChannelType.GuildText ||
          ('guildId' in selected && selected.guildId !== guild.id) ||
          !(await announcementChannel(guild, selected.id))
        ) {
          await interaction.editReply('Choose a server text channel where the bot can view, send messages and embed links.');
          autoDismiss(interaction, 15_000);
          return;
        }
        await saveSettings(guild.id, { birthdayChannel: selected.id });
        await interaction.editReply({ content: `Announcement channel set to <#${selected.id}>.`, allowedMentions: { parse: [] } });
        autoDismiss(interaction, 5_000);
        return;
      }
      case 'view-channel':
        await interaction.editReply(settings?.birthdayChannel ? `Announcement channel: <#${settings.birthdayChannel}>.` : 'Announcements are disabled.');
        autoDismiss(interaction, 30_000);
        return;
      case 'clear-channel':
        await saveSettings(guild.id, { birthdayChannel: null });
        await interaction.editReply('Birthday announcements disabled.');
        autoDismiss(interaction, 5_000);
        return;
      case 'set-language': {
        const language = interaction.options.getString('language', true);
        if (language !== 'en' && language !== 'vi') {
          await interaction.editReply('Select English or Vietnamese.');
          autoDismiss(interaction, 15_000);
          return;
        }
        await saveSettings(guild.id, { birthdayLanguage: language });
        await interaction.editReply(`Announcement language set to ${language === 'en' ? 'English' : 'Vietnamese'}.`);
        autoDismiss(interaction, 5_000);
        return;
      }
      case 'remove': {
        const removed = await removeBirthdays(guild.id, interaction.options.getUser('user', true).id);
        await interaction.editReply(removed ? 'Birthday registration removed.' : 'No birthday registration found.');
        if (removed) autoDismiss(interaction, 5_000);
        return;
      }
      case 'remove-all': {
        const button = await confirm(interaction, 'Remove all birthday registrations from this server?');
        if (!button) return;
        response = button;
        await response.editReply(`Removed ${await removeBirthdays(guild.id)} birthday registration(s).`);
        autoDismiss(response, 5_000);
        return;
      }
      case 'stats': {
        const rows = await listBirthdays(guild.id);
        const dates = rows.map((row) => upcomingDate(row, today));
        await interaction.editReply(
          [
            `Registrations: ${rows.length}`,
            `Upcoming (30 days): ${dates.filter(Boolean).length}`,
            `Today: ${dates.filter((date) => date === today).length}`,
            `Age visibility enabled: ${rows.filter((row) => row.showAge).length}`,
            `Announcements: ${settings?.birthdayChannel ? `enabled in <#${settings.birthdayChannel}>` : 'disabled'}`,
            `Language: ${settings?.birthdayLanguage ?? 'en'}`,
            'Schedule: 09:00 Australia/Sydney',
            `Last processed date: ${settings?.birthdayProcessedDate ?? 'Never'}`,
          ].join('\n')
        );
        autoDismiss(interaction, 60_000);
        return;
      }
      case 'test': {
        if (!(await announcementChannel(guild, settings?.birthdayChannel))) {
          await interaction.editReply('Configure a valid announcement channel with the required bot permissions first.');
          autoDismiss(interaction, 15_000);
          return;
        }
        const sample = [{ userId: 'sample-1', age: 31 }];
        if (interaction.options.getBoolean('multiple')) sample.push({ userId: 'sample-2', age: 28 });
        await interaction.editReply(announcementPayloads(sample, today, settings?.birthdayLanguage ?? 'en', true)[0]);
        autoDismiss(interaction, 60_000);
        return;
      }
      case 'run': {
        const force = interaction.options.getBoolean('force') ?? false;
        if (force) {
          const button = await confirm(interaction, 'Resend today’s announcement? Birthday members may receive another notification.');
          if (!button) return;
          response = button;
        }
        manualRun = true;
        const execution = { adminId: interaction.user.id, guildId: guild.id, force, time: new Date().toISOString() };
        try {
          const outcome = await processBirthdayGuild(guild, force ? 'force' : 'manual');
          logger.info('[birthday]: Manual run', { ...execution, outcome });
          await response.editReply(outcome);
          autoDismiss(response, 15_000);
        } catch {
          logger.warn('[birthday]: Manual run failed', execution);
          throw new Error('Birthday run failed');
        }
        return;
      }
    }
  } catch {
    birthdayError('admin');
    if (interaction.deferred) {
      await response.editReply('Could not complete the birthday admin command. Please try again.');
      if (manualRun) autoDismiss(response, 15_000);
    } else if (!interaction.replied) await interaction.reply({ content: 'Could not complete the birthday admin command.', flags: MessageFlags.Ephemeral });
  }
};

export default { data, execute } satisfies SlashCommand;
