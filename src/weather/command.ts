import { type ChatInputCommandInteraction, InteractionContextType, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { autoDismiss } from '../shared/discord/auto-dismiss';
import type { SlashCommand, SlashCommandHandler } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { DEFAULT_LOCATION, fetchForecast, findLocation } from './fetch-weather';
import { buildWeatherEmbed } from './weather-embed';

const data = new SlashCommandBuilder()
  .setName('weather')
  .setDescription('Get current weather report at location')
  .addStringOption((option) => option.setName('location').setDescription('The location you want a weather report on. Default: Melbourne'))
  .setContexts(InteractionContextType.Guild);

const replyUnavailable = async (interaction: ChatInputCommandInteraction, content: string) => {
  const reply = await interaction.followUp({ content, flags: MessageFlags.Ephemeral });

  autoDismiss(interaction, 10_000, reply.id); // Dismiss ephemeral message after 10 seconds
  autoDismiss(interaction, 0); // Dismiss the original "Fetching weather…" message immediately
};

export const weather: SlashCommandHandler = async (interaction) => {
  await interaction.reply('Fetching weather…');

  const query = interaction.options.getString('location')?.trim();
  const location = query || DEFAULT_LOCATION.name;

  logger.info(`[weather]: ${interaction.user.tag} is getting the weather for location ${location}`);
  setSpanAttributes({ 'bot.weather.location': location });

  const failed = async (stage: 'geocoding' | 'forecast', error: Error) => {
    recordSpanError(error, 'err-weather-fetch-failed');
    setSpanAttributes({ 'bot.weather.success': false, 'bot.weather.reason': stage });
    // error.name separates TimeoutError, ZodError and SyntaxError without a custom class.
    // wretch HTTP failures are a plain Error, so their status is logged separately.
    logger.error('[weather]: Error getting weather data', {
      location,
      stage,
      failure: error.name,
      status: 'status' in error ? error.status : undefined,
      detail: String(error),
      cause: error.cause,
    });
    await replyUnavailable(interaction, 'Could not get weather for that location. Check the location name or try again later.');
  };

  const found = await Result.safe(findLocation(query));
  if (found.isErr()) return failed('geocoding', found.unwrapErr());

  const place = found.unwrap();
  if (!place) {
    // An unknown place is a normal user outcome, so no error span.
    logger.warn('[weather]: No matching location', { location });
    return replyUnavailable(interaction, 'Could not find that location. Try a city name or use a comma, for example Sydney, NSW.');
  }

  const forecast = await Result.safe(fetchForecast(place));
  if (forecast.isErr()) return failed('forecast', forecast.unwrapErr());

  logger.info('[weather]: Weather data received');
  setSpanAttributes({ 'bot.weather.success': true });

  await interaction.editReply({
    content: null,
    embeds: [buildWeatherEmbed(forecast.unwrap())],
  });
};

const command: SlashCommand = {
  data,
  execute: weather,
};

export default command;
