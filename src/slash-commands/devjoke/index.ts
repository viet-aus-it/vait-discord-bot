import { EmbedBuilder, escapeMarkdown, InteractionContextType, MessageFlags, SlashCommandBuilder, spoiler } from 'discord.js';
import { Result } from 'oxide.ts';
import { z } from 'zod';

import { autoDismiss } from '../../utils/auto-dismiss';
import { logger } from '../../utils/logger';
import { recordSpanError } from '../../utils/tracer';
import type { SlashCommand, SlashCommandHandler } from '../builder';
import { fetchJoke } from './fetch-joke';

const EMBED_DESCRIPTION_LIMIT = 4096;

const escapeJokeText = (text: string) =>
  escapeMarkdown(text, { heading: true, bulletedList: true, numberedList: true, maskedLink: true, spoiler: false })
    .replaceAll('|', '\\|')
    .replaceAll('<', '<\u200b')
    .replaceAll('>', '\\>')
    .replaceAll('@', '@\u200b');

const data = new SlashCommandBuilder().setName('devjoke').setDescription('Get a random programming joke.').setContexts(InteractionContextType.Guild);

export const execute: SlashCommandHandler = async (interaction) => {
  await interaction.reply('Fetching a developer joke…');

  const result = await Result.safe(
    fetchJoke().then((joke) => {
      // Keep the delivery on one line so a single spoiler covers the whole punchline.
      const description =
        joke.type === 'single'
          ? escapeJokeText(joke.joke)
          : `${escapeJokeText(joke.setup)}\n\n${spoiler(escapeJokeText(joke.delivery.replaceAll(/[\r\n]+/g, ' ')))}`;

      return z.string().max(EMBED_DESCRIPTION_LIMIT).parse(description);
    })
  );
  if (result.isErr()) {
    const error = result.unwrapErr();
    recordSpanError(error, 'err-devjoke-fetch-failed');
    logger.error('[devjoke]: Could not retrieve a programming joke', error);
    const reply = await interaction
      .followUp({ content: 'Could not get a developer joke. Try again shortly.', flags: MessageFlags.Ephemeral })
      .finally(() => autoDismiss(interaction, 0));
    autoDismiss(interaction, 10_000, reply.id);
    return;
  }

  const embed = new EmbedBuilder().setTitle('💻 Developer Joke').setDescription(result.unwrap()).setFooter({ text: 'Powered by JokeAPI' });

  await interaction.editReply({ content: null, embeds: [embed], allowedMentions: { parse: [] } }).catch((error: unknown) => {
    autoDismiss(interaction, 0);
    throw error;
  });
};

const command: SlashCommand = { data, execute };

export default command;
