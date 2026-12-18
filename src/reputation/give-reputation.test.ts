import { Collection, MessageFlags, type User } from 'discord.js';
import { describe, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import * as member from '../member/repository';
import { execute, thankUserInMessage } from './give-reputation';

describe('rep give', () => {
  describe('Thank user in a message', () => {
    chatInputCommandInteractionTest('should do nothing if bot is saying the keywords', async ({ message }) => {
      message.content = 'thank';
      message.author.id = '0';
      message.author.bot = true;

      await thankUserInMessage(message);

      expect(message.reply).not.toHaveBeenCalled();
    });

    chatInputCommandInteractionTest('should do nothing if user mention no one', async ({ message }) => {
      message.content = 'thank';
      message.author.id = '0';
      message.author.bot = false;
      const mockUsers = new Collection<string, User>();
      message.mentions.users = mockUsers as typeof message.mentions.users;

      await thankUserInMessage(message);

      expect(message.reply).not.toHaveBeenCalled();
    });

    chatInputCommandInteractionTest('should do nothing if only bot is mentioned', async ({ message }) => {
      message.content = 'thank';
      message.author.id = '0';
      message.author.bot = false;
      const mockUsers = new Collection<string, User>();
      mockUsers.set('0', Object.assign(mockDeep<User>(), { id: '1', bot: true }));
      message.mentions.users = mockUsers as typeof message.mentions.users;

      await thankUserInMessage(message);

      expect(message.reply).not.toHaveBeenCalled();
    });

    chatInputCommandInteractionTest('should do nothing message if user mention themself', async ({ message }) => {
      message.content = 'thank';
      message.author.id = '0';
      message.author.bot = false;
      const mockUsers = new Collection<string, User>();
      mockUsers.set('0', Object.assign(mockDeep<User>(), { id: '0', bot: false }));
      message.mentions.users = mockUsers as typeof message.mentions.users;

      await thankUserInMessage(message);

      expect(message.reply).not.toHaveBeenCalled();
    });

    chatInputCommandInteractionTest('should call reply and add rep if user mention another user', async ({ message }) => {
      message.content = 'thank';
      message.author.id = '0';
      message.author.bot = false;
      const mockUsers = new Collection<string, User>();
      mockUsers.set('0', Object.assign(mockDeep<User>(), { id: '1', bot: false }));
      message.mentions.users = mockUsers as typeof message.mentions.users;

      await thankUserInMessage(message);

      expect(message.channel.send).toHaveBeenCalledOnce();
    });

    chatInputCommandInteractionTest('should give rep multiple times if mentions more than one user', async ({ message }) => {
      message.content = 'thank';
      message.author.id = '0';
      message.author.bot = false;
      const mockUsers = new Collection<string, User>();
      mockUsers.set('0', Object.assign(mockDeep<User>(), { id: '0', bot: false }));
      mockUsers.set('1', Object.assign(mockDeep<User>(), { id: '1', bot: true }));
      mockUsers.set('2', Object.assign(mockDeep<User>(), { id: '2', bot: false }));
      mockUsers.set('3', Object.assign(mockDeep<User>(), { id: '3', bot: false }));
      message.mentions.users = mockUsers as typeof message.mentions.users;

      await thankUserInMessage(message);

      expect(message.channel.send).toHaveBeenCalledOnce();
    });
  });

  describe('Give rep slash command', () => {
    chatInputCommandInteractionTest('should send reject message if user mention themself', async ({ interaction }) => {
      interaction.options.getUser.mockReturnValueOnce(Object.assign(mockDeep<User>(), { id: '0', bot: false }));
      interaction.member!.user.id = '0';

      await execute(interaction);

      expect(interaction.reply).toHaveBeenCalledOnce();
      expect(interaction.reply).toHaveBeenCalledWith({ content: 'You cannot give rep to a bot or yourself', flags: MessageFlags.Ephemeral });
    });

    chatInputCommandInteractionTest('should send reject message if user mention a bot', async ({ interaction }) => {
      const mockUser = Object.assign(mockDeep<User>(), { id: '1', bot: true });
      interaction.options.getUser.mockReturnValueOnce(mockUser);

      await execute(interaction);

      expect(interaction.reply).toHaveBeenCalledOnce();
      expect(interaction.reply).toHaveBeenCalledWith({ content: 'You cannot give rep to a bot or yourself', flags: MessageFlags.Ephemeral });
    });

    chatInputCommandInteractionTest('should call reply and add rep if user mention another user', async ({ interaction }) => {
      const mockUser = Object.assign(mockDeep<User>(), { id: '1', bot: false });
      interaction.member!.user.id = '0';
      interaction.options.getUser.mockReturnValueOnce(mockUser);

      await execute(interaction);

      expect(interaction.reply).toHaveBeenCalledOnce();
    });

    chatInputCommandInteractionTest('should reply ephemerally if giving rep fails', async ({ interaction }) => {
      const mockUser = Object.assign(mockDeep<User>(), { id: '1', bot: false });
      interaction.member!.user.id = '0';
      interaction.options.getUser.mockReturnValueOnce(mockUser);
      vi.spyOn(member, 'getOrCreateUser').mockRejectedValueOnce(new Error('db down'));

      await execute(interaction);

      expect(interaction.reply).toHaveBeenCalledOnce();
      expect(interaction.reply).toHaveBeenCalledWith({ content: 'Cannot give reputation. Please try again later.', flags: MessageFlags.Ephemeral });
    });
  });
});
