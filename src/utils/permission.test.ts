import { Collection, type GuildMember, PermissionFlagsBits, type Role } from 'discord.js';
import { describe, expect, it } from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';

import { isAdmin, isModerator } from './permission';

describe('permission', () => {
  describe('isModerator', () => {
    it('Should return false if message does not contain member information', () => {
      const output = isModerator(null);
      expect(output).toBeFalsy();
    });

    it('Should return false for user without roles', () => {
      const fakeMember = mockDeep<GuildMember>();
      Object.assign(fakeMember.roles, { cache: new Collection<string, Role>() });
      const output = isModerator(fakeMember);
      expect(output).toBeFalsy();
    });

    it('Should return true for user with moderator role', () => {
      const fakeRole = mock<Role>();
      fakeRole.name = 'Moderator';
      const fakeRoles = new Collection<string, Role>();
      fakeRoles.set('1', fakeRole);
      const fakeMember = mockDeep<GuildMember>();
      Object.assign(fakeMember.roles, { cache: fakeRoles });
      const output = isModerator(fakeMember);
      expect(output).toBeTruthy();
    });
  });

  describe('isAdmin', () => {
    it('Should return false if message does not contain member information', () => {
      const fakeMember = null;
      const output = isAdmin(fakeMember);
      expect(output).toBeFalsy();
    });

    it('Should return false for user without permissions', () => {
      const fakeMember = mockDeep<GuildMember>();
      fakeMember.permissions.has.mockReturnValue(false);
      const output = isAdmin(fakeMember);
      expect(output).toBeFalsy();
    });

    it('Should return true for user with admin permissions', () => {
      const fakeMember = mockDeep<GuildMember>();
      fakeMember.permissions.has.mockImplementation((flag) => flag === PermissionFlagsBits.Administrator);
      const output = isAdmin(fakeMember);
      expect(output).toBeTruthy();
    });
  });
});
