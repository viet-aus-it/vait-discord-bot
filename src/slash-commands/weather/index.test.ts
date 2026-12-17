import { MessageFlags } from 'discord.js';
import { HttpResponse, http } from 'msw/http';
import { describe, expect } from 'vitest';
import { captor } from 'vitest-mock-extended';

import command, { DEFAULT_LOCATION } from '.';
import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import { server } from '../../../test/mocks/msw/server';
import { WEATHER_URL } from './fetch-weather';

describe('Weather test', () => {
  chatInputCommandInteractionTest('Should reply command with weather data', async ({ interaction }) => {
    interaction.options.getString.mockReturnValueOnce('Hanoi');

    await command.execute(interaction);
    expect(interaction.editReply).toHaveBeenCalledOnce();

    const message = captor<string>();
    expect(interaction.editReply).toHaveBeenCalledWith(message);
    expect(message.value).toContain('Hanoi');
  });

  chatInputCommandInteractionTest('Should run with default input if no input is given', async ({ interaction }) => {
    interaction.options.getString.mockReturnValueOnce('');

    await command.execute(interaction);
    expect(interaction.editReply).toHaveBeenCalledOnce();

    const message = captor<string>();
    expect(interaction.editReply).toHaveBeenCalledWith(message);
    expect(message.value).toContain(DEFAULT_LOCATION);
  });

  chatInputCommandInteractionTest('Should construct the URL correctly if input has many words', async ({ interaction }) => {
    interaction.options.getString.mockReturnValueOnce('Ho Chi Minh City');

    await command.execute(interaction);
    expect(interaction.editReply).toHaveBeenCalledOnce();

    const message = captor<string>();
    expect(interaction.editReply).toHaveBeenCalledWith(message);
    expect(message.value).toContain('Ho+Chi+Minh+City');
  });

  chatInputCommandInteractionTest('Should reply with error if given an error location', async ({ interaction }) => {
    interaction.options.getString.mockReturnValueOnce('ErrorLocation');

    await command.execute(interaction);
    expect(interaction.deleteReply).toHaveBeenCalledOnce();
    expect(interaction.followUp).toHaveBeenCalledWith({ content: 'Error getting weather data for location.', flags: MessageFlags.Ephemeral });
  });

  chatInputCommandInteractionTest('Should reply with error if input is valid but weather data cannot be downloaded', async ({ interaction }) => {
    interaction.options.getString.mockReturnValueOnce('Brisbane');
    const endpoint = http.get(`${WEATHER_URL}:location`, () => {
      return HttpResponse.error();
    });
    server.use(endpoint);

    await command.execute(interaction);
    expect(interaction.deleteReply).toHaveBeenCalledOnce();
    expect(interaction.followUp).toHaveBeenCalledWith({ content: 'Error getting weather data for location.', flags: MessageFlags.Ephemeral });
  });
});
