import type { User } from 'discord.js';
import { describe, expect, vi } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { chatInputCommandInteractionTest } from '../../test/fixtures/chat-input-command-interaction';
import { getRandomBoolean, getRandomIntInclusive } from '../shared/lib/random';
import { danhSomeone } from './command';

vi.mock('../shared/lib/random');
const mockRandomInt = vi.mocked(getRandomIntInclusive);
const mockRandomBoolean = vi.mocked(getRandomBoolean);

describe('hit', () => {
  chatInputCommandInteractionTest('should not allow user to hit bot', async ({ interaction }) => {
    interaction.client.user.id = '1';
    interaction.member!.user.id = '2';
    interaction.options.getUser.mockImplementationOnce((param: string) => {
      if (param === 'target1') return Object.assign(mockDeep<User>(), { id: '1' });

      return null;
    });

    await danhSomeone(interaction);
    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith("<@2>, I'm your father, you can't hit me.");
  });

  chatInputCommandInteractionTest('should not allow user to hit themself', async ({ interaction }) => {
    interaction.client.user.id = '1';
    interaction.member!.user.id = '2';
    interaction.options.getUser.mockImplementationOnce((param: string) => {
      if (param === 'target1') return Object.assign(mockDeep<User>(), { id: '2' });

      return null;
    });

    await danhSomeone(interaction);
    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith('Stop hitting yourself <@2>, hit someone else.');
  });

  chatInputCommandInteractionTest('should allow user to hit someone else', async ({ interaction }) => {
    interaction.client.user.id = '1';
    interaction.member!.user.id = '2';
    interaction.options.getUser.mockImplementationOnce((param: string) => {
      if (param === 'target1') return Object.assign(mockDeep<User>(), { id: '3' });

      return null;
    });
    mockRandomInt.mockReturnValueOnce(1);
    mockRandomBoolean.mockReturnValueOnce(false);

    await danhSomeone(interaction);
    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith('<@3> takes 1 dmg.');
  });

  chatInputCommandInteractionTest('should allow user to hit someone else with a crit', async ({ interaction }) => {
    interaction.client.user.id = '1';
    interaction.member!.user.id = '2';
    interaction.options.getUser.mockImplementationOnce((param: string) => {
      if (param === 'target1') return Object.assign(mockDeep<User>(), { id: '3' });

      return null;
    });
    mockRandomInt.mockReturnValueOnce(1);
    mockRandomBoolean.mockReturnValueOnce(true);

    await danhSomeone(interaction);
    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith('<@3> takes 1 dmg. Critical Hit!');
  });

  chatInputCommandInteractionTest('should allow user to hit many people', async ({ interaction }) => {
    interaction.client.user.id = '1';
    interaction.member!.user.id = '2';
    interaction.options.getUser
      .mockReturnValueOnce(Object.assign(mockDeep<User>(), { id: '3' }))
      .mockReturnValueOnce(Object.assign(mockDeep<User>(), { id: '4' }))
      .mockReturnValueOnce(Object.assign(mockDeep<User>(), { id: '5' }))
      .mockReturnValueOnce(Object.assign(mockDeep<User>(), { id: '6' }))
      .mockReturnValueOnce(Object.assign(mockDeep<User>(), { id: '7' }))
      .mockReturnValueOnce(Object.assign(mockDeep<User>(), { id: '8' }))
      .mockReturnValueOnce(Object.assign(mockDeep<User>(), { id: '9' }))
      .mockReturnValueOnce(Object.assign(mockDeep<User>(), { id: '10' }))
      .mockReturnValueOnce(Object.assign(mockDeep<User>(), { id: '11' }))
      .mockReturnValueOnce(Object.assign(mockDeep<User>(), { id: '12' }));
    mockRandomInt.mockReturnValue(1);
    mockRandomBoolean.mockReturnValueOnce(false);

    await danhSomeone(interaction);
    expect(interaction.reply).toHaveBeenCalledOnce();
    expect(interaction.reply).toHaveBeenCalledWith(
      `<@3> takes 1 dmg.
<@4> takes 1 dmg.
<@5> takes 1 dmg.
<@6> takes 1 dmg.
<@7> takes 1 dmg.
<@8> takes 1 dmg.
<@9> takes 1 dmg.
<@10> takes 1 dmg.
<@11> takes 1 dmg.
<@12> takes 1 dmg.`
    );
  });
});
