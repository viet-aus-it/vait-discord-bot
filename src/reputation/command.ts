import { InteractionContextType, SlashCommandBuilder } from 'discord.js';

import type { SlashCommand, SlashCommandHandler } from '../shared/discord/slash-command';
import checkRep from './check-reputation';
import giveRep from './give-reputation';
import giveThread from './give-thread';
import leaderboard from './leaderboard';
import resetThread from './reset-thread';
import setRep from './set-reputation';
import takeRep from './take-reputation';

const data = new SlashCommandBuilder()
  .setName('rep')
  .setDescription('Reputation module')
  .setContexts(InteractionContextType.Guild)
  .addSubcommand(checkRep.data)
  .addSubcommand(giveRep.data)
  .addSubcommand(giveThread.data)
  .addSubcommand(resetThread.data)
  .addSubcommand(takeRep.data)
  .addSubcommand(setRep.data)
  .addSubcommand(leaderboard.data);

const subcommands = [checkRep, giveRep, giveThread, resetThread, takeRep, setRep, leaderboard];

export const execute: SlashCommandHandler = async (interaction) => {
  const requestedSubcommand = interaction.options.getSubcommand(true);

  const subcommand = subcommands.find((cmd) => cmd.data.name === requestedSubcommand);
  await subcommand?.execute(interaction);
};

const command: SlashCommand = {
  data,
  execute,
};

export default command;
