import { InteractionContextType, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { isBlank } from '../../utils/is-blank';
import { logger } from '../../utils/logger';
import { recordSpanError, setSpanAttributes } from '../../utils/tracer';
import type { SlashCommand, SlashCommandHandler } from '../builder';
import { fetchWeather } from './fetch-weather';

export const DEFAULT_LOCATION = 'Brisbane';

const data = new SlashCommandBuilder()
  .setName('weather')
  .setDescription('Get current weather report at location')
  .addStringOption((option) => option.setName('location').setDescription('The location you want a weather report on. Default: Brisbane'))
  .setContexts(InteractionContextType.Guild);

const weather: SlashCommandHandler = async (interaction) => {
  await interaction.deferReply();

  let location = interaction.options.getString('location');

  if (!location || isBlank(location)) {
    location = DEFAULT_LOCATION;
  }
  logger.info(`[weather]: ${interaction.user.tag} is getting the weather for location ${location}`);

  const weatherData = await Result.safe(fetchWeather(location));
  setSpanAttributes({ 'bot.weather.location': location });
  if (weatherData.isErr()) {
    recordSpanError(weatherData.unwrapErr(), 'err-weather-fetch-failed');
    logger.error('[weather]: Error getting weather data', weatherData.unwrapErr());
    // Deferred reply ephemerality is fixed at defer time, so errors are deleted and re-sent as ephemeral follow-ups.
    await interaction.deleteReply();
    await interaction.followUp({ content: 'Error getting weather data for location.', flags: MessageFlags.Ephemeral });
    return;
  }

  logger.info('[weather]: Weather data received');
  await interaction.editReply(`\`\`\`\n${weatherData.unwrap()}\n\`\`\``);
};

const command: SlashCommand = {
  data,
  execute: weather,
};

export default command;
