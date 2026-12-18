import { InteractionContextType, SlashCommandBuilder } from 'discord.js';

import type { AutocompleteHandler, SlashCommand, SlashCommandHandler, Subcommand } from '../../shared/discord/slash-command';
import referralDelete from './referral-delete';
import referralList from './referral-list';
import referralNew from './referral-new';
import referralRandom from './referral-random';
import referralUpdate from './referral-update';

// referral new $SERVICE_NAME $LINK/CODE $EXPIRY_DATE(DD/MM/YYYY)
// referral random $SERVICE_NAME

const subcommandsWithoutAutocomplete: Subcommand[] = [referralNew, referralRandom, referralUpdate, referralDelete];
const subcommands = subcommandsWithoutAutocomplete.concat([referralList]);

const getData = () => {
  const data = new SlashCommandBuilder()
    .setName('referral')
    .setDescription('Get referral code or link for services')
    .addSubcommand(referralNew.data)
    .addSubcommand(referralRandom.data)
    .addSubcommand(referralList.data)
    .addSubcommand(referralUpdate.data)
    .addSubcommand(referralDelete.data)
    .setContexts(InteractionContextType.Guild);

  return data;
};

const autocomplete: AutocompleteHandler = async (interaction) => {
  const requestedSubcommand = interaction.options.getSubcommand(true);
  if (requestedSubcommand === 'list') {
    return;
  }
  const subcommand = subcommandsWithoutAutocomplete.find(({ data: { name } }) => name === requestedSubcommand);
  return subcommand?.autocomplete?.(interaction);
};

export const execute: SlashCommandHandler = async (interaction) => {
  const requestedSubcommand = interaction.options.getSubcommand(true);
  const subcommand = subcommands.find(({ data: { name } }) => name === requestedSubcommand);
  return subcommand?.execute?.(interaction);
};

const command: SlashCommand = {
  data: getData(),
  execute,
  autocomplete,
};

export default command;
