import { type ChatInputCommandInteraction, InteractionContextType, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { autoDismiss } from '../../utils/auto-dismiss';
import { logger } from '../../utils/logger';
import { recordSpanError, setSpanAttributes } from '../../utils/tracer';
import type { SlashCommand } from '../builder';
import { DEFAULT_LOCATION, WeatherLocationNotFound, WeatherRequestError, fetchWeather } from './fetch-weather';
import { buildWeatherEmbed } from './weather-embed';

const data = new SlashCommandBuilder()
  .setName('weather')
  .setDescription('Get current weather report at location')
  .addStringOption((option) => option.setName('location').setDescription('The location you want a weather report on. Default: Melbourne'))
  .setContexts(InteractionContextType.Guild);

export const weather = async (interaction: ChatInputCommandInteraction) => {
  await interaction.reply('Fetching weather…');

  const query = interaction.options.getString('location')?.trim();
  const location = query || DEFAULT_LOCATION.name;
  logger.info(`[weather]: ${interaction.user.tag} is getting the weather for location ${location}`);

  const weatherData = await Result.safe(fetchWeather(query));
  setSpanAttributes({ 'bot.weather.location': location });
  if (weatherData.isErr()) {
    const error = weatherData.unwrapErr();
    recordSpanError(error, 'err-weather-fetch-failed');
    const notFound = error instanceof WeatherLocationNotFound;
    logger.error('[weather]: Error getting weather data', {
      location,
      stage: error instanceof WeatherRequestError ? error.stage : notFound ? 'geocoding' : undefined,
      failure: error instanceof WeatherRequestError ? error.failure : notFound ? 'no-match' : 'unexpected',
      detail: String(error),
    });

    const reply = await interaction.followUp({
      content: notFound
        ? 'Could not find that location. Try a city name or use a comma, for example Sydney, NSW.'
        : 'Could not get weather for that location. Check the location name or try again later.',
      flags: MessageFlags.Ephemeral,
    });
    autoDismiss(interaction, 10_000, reply.id); // Dismiss ephemeral message after 10 seconds
    autoDismiss(interaction, 0); //Dismiss the original "Fetching weather…" message immediately

    return;
  }

  logger.info('[weather]: Weather data received');
  await interaction.editReply({
    content: null,
    embeds: [buildWeatherEmbed(weatherData.unwrap())],
  });
};

const command: SlashCommand = {
  data,
  execute: weather,
};

export default command;
