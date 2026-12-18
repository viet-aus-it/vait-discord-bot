import { MessageFlags } from 'discord.js';
import type { GuildMember, InteractionResponse } from 'discord.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../../test/fixtures/chat-input-command-interaction';
import birthdayAdmin, { execute } from './command';

describe('birthday-admin', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  chatInputCommandInteractionTest('dispatches an administrator command with a private deferred reply', async ({ interaction }) => {
    const member = mockDeep<GuildMember>();
    member.permissions.has.mockReturnValue(true);
    interaction.member = member;
    interaction.inCachedGuild.mockReturnValue(true);
    interaction.memberPermissions?.has.mockReturnValue(false);
    interaction.options.getSubcommand.mockReturnValue('view-channel');

    await execute(interaction);

    expect(interaction.deferReply).toHaveBeenCalledWith({
      flags: MessageFlags.Ephemeral,
    });
    expect(interaction.editReply).toHaveBeenCalledWith('Announcements are disabled.');
  });
  chatInputCommandInteractionTest('starts dismissal only after Discord acknowledges the reply', async ({ interaction }) => {
    interaction.memberPermissions?.has.mockReturnValue(false);
    const reply = mockDeep<InteractionResponse>();
    let sent!: () => void;
    interaction.reply.mockImplementation(
      () =>
        new Promise((resolve) => {
          sent = () => resolve(reply);
        })
    );
    const execution = execute(interaction);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    sent();
    await execution;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(interaction.deleteReply).toHaveBeenCalledOnce();
  });

  chatInputCommandInteractionTest('denies set-channel to regular members', async ({ interaction }) => {
    interaction.options.getSubcommand.mockReturnValue('set-channel');
    interaction.memberPermissions?.has.mockReturnValue(false);
    await execute(interaction);
    expect(interaction.reply).toHaveBeenCalledWith({
      content: 'Administrator permission is required in this server.',
      flags: MessageFlags.Ephemeral,
    });
    expect(interaction.deferReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledOnce();
  });

  chatInputCommandInteractionTest('denies view-channel to regular members', async ({ interaction }) => {
    interaction.options.getSubcommand.mockReturnValue('view-channel');
    interaction.memberPermissions?.has.mockReturnValue(false);
    await execute(interaction);
    expect(interaction.reply).toHaveBeenCalledWith({
      content: 'Administrator permission is required in this server.',
      flags: MessageFlags.Ephemeral,
    });
    expect(interaction.deferReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledOnce();
  });

  chatInputCommandInteractionTest('denies clear-channel to regular members', async ({ interaction }) => {
    interaction.options.getSubcommand.mockReturnValue('clear-channel');
    interaction.memberPermissions?.has.mockReturnValue(false);
    await execute(interaction);
    expect(interaction.reply).toHaveBeenCalledWith({
      content: 'Administrator permission is required in this server.',
      flags: MessageFlags.Ephemeral,
    });
    expect(interaction.deferReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledOnce();
  });

  chatInputCommandInteractionTest('denies remove to regular members', async ({ interaction }) => {
    interaction.options.getSubcommand.mockReturnValue('remove');
    interaction.memberPermissions?.has.mockReturnValue(false);
    await execute(interaction);
    expect(interaction.reply).toHaveBeenCalledWith({
      content: 'Administrator permission is required in this server.',
      flags: MessageFlags.Ephemeral,
    });
    expect(interaction.deferReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledOnce();
  });

  chatInputCommandInteractionTest('denies remove-all to regular members', async ({ interaction }) => {
    interaction.options.getSubcommand.mockReturnValue('remove-all');
    interaction.memberPermissions?.has.mockReturnValue(false);
    await execute(interaction);
    expect(interaction.reply).toHaveBeenCalledWith({
      content: 'Administrator permission is required in this server.',
      flags: MessageFlags.Ephemeral,
    });
    expect(interaction.deferReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledOnce();
  });

  chatInputCommandInteractionTest('denies stats to regular members', async ({ interaction }) => {
    interaction.options.getSubcommand.mockReturnValue('stats');
    interaction.memberPermissions?.has.mockReturnValue(false);
    await execute(interaction);
    expect(interaction.reply).toHaveBeenCalledWith({
      content: 'Administrator permission is required in this server.',
      flags: MessageFlags.Ephemeral,
    });
    expect(interaction.deferReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledOnce();
  });

  it('registers preview as the birthday announcement subcommand', () => {
    const subcommandNames = (birthdayAdmin.data.toJSON().options ?? []).map(({ name }) => name);
    expect(subcommandNames).toContain('preview');
  });

  chatInputCommandInteractionTest('denies preview to regular members', async ({ interaction }) => {
    interaction.options.getSubcommand.mockReturnValue('preview');
    interaction.memberPermissions?.has.mockReturnValue(false);
    await execute(interaction);
    expect(interaction.reply).toHaveBeenCalledWith({
      content: 'Administrator permission is required in this server.',
      flags: MessageFlags.Ephemeral,
    });
    expect(interaction.deferReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledOnce();
  });

  chatInputCommandInteractionTest('denies run to regular members', async ({ interaction }) => {
    interaction.options.getSubcommand.mockReturnValue('run');
    interaction.memberPermissions?.has.mockReturnValue(false);
    await execute(interaction);
    expect(interaction.reply).toHaveBeenCalledWith({
      content: 'Administrator permission is required in this server.',
      flags: MessageFlags.Ephemeral,
    });
    expect(interaction.deferReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(interaction.deleteReply).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(interaction.deleteReply).toHaveBeenCalledOnce();
  });
});
