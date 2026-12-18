import { InteractionContextType, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { Result } from 'oxide.ts';

import { isBlank } from '../../utils/is-blank';
import { logger } from '../../utils/logger';
import { fetchLastMessageBeforeId } from '../../utils/message-fetcher';
import { getRandomBoolean } from '../../utils/random';
import { recordSpanError } from '../../utils/tracer';
import type { SlashCommand, SlashCommandHandler } from '../builder';

const data = new SlashCommandBuilder()
  .setName('mock')
  .setDescription('Mock a sentence. SpOnGeBoB sTyLe.')
  .addStringOption((option) => option.setName('sentence').setDescription('The sentence to mock'))
  .setContexts(InteractionContextType.Guild);

function generateMockText(message: string) {
  return message
    .trim()
    .toLowerCase()
    .split('')
    .reduce((outputText, character) => {
      const randomBoolean = getRandomBoolean();
      const spongeCharacter = randomBoolean ? character.toUpperCase() : character.toLowerCase();

      return `${outputText}${spongeCharacter}`;
    }, '');
}

export const mockSomeone: SlashCommandHandler = async (interaction) => {
  const sentence = interaction.options.getString('sentence');

  if (sentence && !isBlank(sentence)) {
    logger.info(`[mock]: Received message: ${sentence}`);
    const reply = generateMockText(sentence);
    await interaction.reply(reply);
    return;
  }

  // If /mock is detected but content is blank, fetch the latest message in channel
  const fetchedMessage = await Result.safe(fetchLastMessageBeforeId(interaction.channel, interaction.id));

  // If it's still blank at this point, then exit
  if (fetchedMessage.isErr()) {
    recordSpanError(fetchedMessage.unwrapErr(), 'err-fetch-message-failed');
    logger.error('[mock]: Cannot fetch latest message.', fetchedMessage.unwrapErr());
    await interaction.reply({ content: 'Cannot fetch latest message. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  const { content } = fetchedMessage.unwrap();
  if (isBlank(content)) {
    logger.warn('[mock]: Previous message is blank, nothing to mock');
    await interaction.reply({ content: 'Cannot fetch latest message. Please try again later.', flags: MessageFlags.Ephemeral });
    return;
  }

  logger.info(`[mock]: Fetched message: ${content}`);
  const reply = generateMockText(content);
  await interaction.reply(reply);
};

const command: SlashCommand = {
  data,
  execute: mockSomeone,
};

export default command;
