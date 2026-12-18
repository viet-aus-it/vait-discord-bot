import { trace } from '@opentelemetry/api';
import type { Span } from '@opentelemetry/api';
import { MessageFlags } from 'discord.js';
import type { ModalSubmitInteraction } from 'discord.js';
import { afterEach, beforeEach, describe, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import * as db from '../../clients/db';
import { getDbClient } from '../../clients/db';
import { execute } from './index';
import { getBirthday, saveBirthday } from './utils';

describe('birthday set', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  chatInputCommandInteractionTest('shows the modal before any database work and acknowledges submission before reading', async ({ interaction }) => {
    interaction.options.getSubcommand.mockReturnValue('set');
    interaction.user.id = 'birthday-member';
    const modal = mockDeep<ModalSubmitInteraction>();
    modal.fields.getTextInputValue.mockImplementation((id) => (id === 'day' ? '29' : '2000'));
    modal.fields.getStringSelectValues.mockImplementation((id) => (id === 'month' ? ['2'] : ['no']));
    const dbClient = vi.spyOn(db, 'getDbClient');
    let submit!: (modal: ModalSubmitInteraction) => void;
    interaction.awaitModalSubmit.mockReturnValue(new Promise((resolve) => (submit = resolve)));

    const execution = execute(interaction);
    expect(interaction.showModal).toHaveBeenCalledOnce();
    expect(interaction.deferReply).not.toHaveBeenCalled();
    expect(dbClient).not.toHaveBeenCalled();

    submit(modal);
    await execution;
    expect(modal.deferReply).toHaveBeenCalledBefore(dbClient);
    expect(modal.editReply).toHaveBeenCalledWith('Birthday saved: 29 February 2000. Display age: No.');
  });

  chatInputCommandInteractionTest('registers a new member through a private modal', async ({ interaction }) => {
    const span = mockDeep<Span>();
    vi.spyOn(trace, 'getActiveSpan').mockReturnValue(span);
    interaction.user.id = 'birthday-member';
    interaction.options.getSubcommand.mockReturnValue('set');
    const modal = mockDeep<ModalSubmitInteraction>();
    modal.fields.getTextInputValue.mockImplementation((id) => (id === 'day' ? '29' : '2000'));
    modal.fields.getStringSelectValues.mockImplementation((id) => (id === 'month' ? ['2'] : ['yes']));
    interaction.awaitModalSubmit.mockResolvedValue(modal);
    expect(await getDbClient().query.user.findFirst({ where: { id: interaction.user.id } })).toBeUndefined();
    await execute(interaction);
    expect(interaction.showModal).toHaveBeenCalledOnce();
    expect(modal.deferReply).toHaveBeenCalledWith({ flags: MessageFlags.Ephemeral });
    expect(modal.editReply).toHaveBeenCalledWith('Birthday saved: 29 February 2000. Display age: Yes.');
    expect(await getBirthday(interaction.guildId!, interaction.user.id)).toMatchObject({ birthYear: 2000, showAge: true });
    expect(span.setAttributes.mock.calls).toEqual([
      [{ 'bot.birthday.registration_exists': false }],
      [{ 'bot.birthday.success': true, 'bot.birthday.birth_year_provided': true, 'bot.birthday.age_display_enabled': true }],
    ]);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(modal.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(modal.deleteReply).toHaveBeenCalledOnce();
  });
  chatInputCommandInteractionTest('rejects visibility without a year without changing saved consent', async ({ interaction }) => {
    const span = mockDeep<Span>();
    vi.spyOn(trace, 'getActiveSpan').mockReturnValue(span);
    interaction.user.id = 'birthday-member';
    interaction.options.getSubcommand.mockReturnValue('set');
    await saveBirthday(interaction.guildId!, interaction.user.id, { day: 29, month: 2, birthYear: 2000, showAge: true });
    const modal = mockDeep<ModalSubmitInteraction>();
    modal.fields.getTextInputValue.mockImplementation((id) => (id === 'day' ? '29' : ''));
    modal.fields.getStringSelectValues.mockImplementation((id) => (id === 'month' ? ['2'] : ['yes']));
    interaction.awaitModalSubmit.mockResolvedValue(modal);
    await execute(interaction);
    expect(modal.reply).toHaveBeenCalledWith({ content: 'Enter a birth year to display your age, or select No.', flags: MessageFlags.Ephemeral });
    expect(span.setAttributes).toHaveBeenCalledWith({ 'bot.birthday.success': false, 'bot.birthday.skip_reason': 'invalid_registration' });
    expect(span.setStatus).not.toHaveBeenCalled();
    expect(await getBirthday(interaction.guildId!, interaction.user.id)).toMatchObject({ birthYear: 2000, showAge: true });
    await vi.advanceTimersByTimeAsync(14_999);
    expect(modal.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(modal.deleteReply).toHaveBeenCalledOnce();
  });
});
