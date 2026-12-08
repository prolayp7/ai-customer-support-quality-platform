import * as argon2 from 'argon2';
import { beforeAll, describe, expect, it } from 'vitest';
import { PasswordService } from '../../../src/modules/authentication/services/password/password.service.js';

describe('PasswordService', () => {
  const passwordService = new PasswordService();
  const plainPassword = 'correct horse battery staple';
  let hashedPassword: string;

  beforeAll(async () => {
    hashedPassword = await passwordService.hashPassword(plainPassword);
  });

  describe('hashPassword', () => {
    it('hashes a password so it can be verified without storing the plaintext', async () => {
      expect(hashedPassword).not.toBe(plainPassword);
      await expect(
        passwordService.verifyPassword(hashedPassword, plainPassword),
      ).resolves.toBe(true);
    });
  });

  describe('verifyPassword', () => {
    it('returns false when the password does not match the hash', async () => {
      await expect(
        passwordService.verifyPassword(hashedPassword, 'incorrect password'),
      ).resolves.toBe(false);
    });

    it('can perform a dummy verification for an unknown account', async () => {
      await expect(
        passwordService.verifyDummyPassword('incorrect password'),
      ).resolves.toBeUndefined();
    });
  });

  describe('needsRehash', () => {
    it('returns false for a hash produced with the current options', async () => {
      await expect(passwordService.needsRehash(hashedPassword)).resolves.toBe(
        false,
      );
    });

    it('returns true for a hash produced with weaker options', async () => {
      const outdatedHash = await argon2.hash(plainPassword, {
        type: argon2.argon2id,
        memoryCost: 1024,
        timeCost: 1,
        parallelism: 1,
      });

      await expect(passwordService.needsRehash(outdatedHash)).resolves.toBe(
        true,
      );
    });
  });
});
