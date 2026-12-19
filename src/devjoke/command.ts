import { EmbedBuilder, escapeMarkdown, InteractionContextType, MessageFlags, SlashCommandBuilder, spoiler } from 'discord.js';
import { Result } from 'oxide.ts';
import { z } from 'zod';

import { autoDismiss } from '../shared/discord/auto-dismiss';
import type { SlashCommand, SlashCommandHandler } from '../shared/discord/slash-command';
import { logger } from '../shared/telemetry/logger';
import { recordSpanError, setSpanAttributes } from '../shared/telemetry/tracer';
import { fetchJoke } from './fetch-joke';

const EMBED_DESCRIPTION_LIMIT = 4096;

const escapeJokeText = (text: string) =>
  escapeMarkdown(text, { heading: true, bulletedList: true, numberedList: true, maskedLink: true, spoiler: false })
    .replaceAll('|', '\\|')
    .replaceAll('<', '<\u200b')
    .replaceAll('>', '\\>')
    .replaceAll('@', '@\u200b');

const data = new SlashCommandBuilder().setName('devjoke').setDescription('Get a random programming joke.').setContexts(InteractionContextType.Guild);

const fetchJokeDescription = async () => {
  const joke = await fetchJoke();
  // Keep the delivery on one line so a single spoiler covers the whole punchline.
  const description =
    joke.type === 'single'
      ? escapeJokeText(joke.joke)
      : `${escapeJokeText(joke.setup)}\n\n${spoiler(escapeJokeText(joke.delivery.replaceAll(/[\r\n]+/g, ' ')))}`;

  return z.string().max(EMBED_DESCRIPTION_LIMIT).parse(description);
};

export const execute: SlashCommandHandler = async (interaction) => {
  await interaction.reply('Fetching a developer joke…');

  const result = await Result.safe(fetchJokeDescription());
  if (result.isErr()) {
    const error = result.unwrapErr();
    recordSpanError(error, 'err-devjoke-fetch-failed');
    setSpanAttributes({ 'bot.devjoke.success': false, 'bot.devjoke.reason': 'fetch' });
    logger.error('[devjoke]: Could not retrieve a programming joke', error);
    const reply = await Result.safe(interaction.followUp({ content: 'Could not get a developer joke. Try again shortly.', flags: MessageFlags.Ephemeral }));
    autoDismiss(interaction, 0);
    if (reply.isErr()) throw reply.unwrapErr();
    autoDismiss(interaction, 10_000, reply.unwrap().id);
    return;
  }

  const embed = new EmbedBuilder().setTitle('💻 Developer Joke').setDescription(result.unwrap()).setFooter({ text: 'Powered by JokeAPI' });

  const edit = await Result.safe(interaction.editReply({ content: null, embeds: [embed], allowedMentions: { parse: [] } }));
  if (edit.isErr()) {
    autoDismiss(interaction, 0);
    throw edit.unwrapErr();
  }

  setSpanAttributes({ 'bot.devjoke.success': true });
};

const command: SlashCommand = { data, execute };

export default command;
