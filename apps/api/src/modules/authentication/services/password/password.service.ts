import { Injectable, OnModuleInit } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';

@Injectable()
export class PasswordService implements OnModuleInit {
  private readonly options: argon2.HashOptions = {
    type: argon2.argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  };
  private dummyPasswordHash: string | undefined;

  async onModuleInit(): Promise<void> {
    this.dummyPasswordHash = await this.createDummyPasswordHash();
  }

  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, this.options);
  }

  async verifyPassword(
    hashedPassword: string,
    plainPassword: string,
  ): Promise<boolean> {
    return argon2.verify(hashedPassword, plainPassword);
  }

  async verifyDummyPassword(plainPassword: string): Promise<void> {
    this.dummyPasswordHash ??= await this.createDummyPasswordHash();
    await argon2.verify(this.dummyPasswordHash, plainPassword);
  }

  async needsRehash(hashedPassword: string): Promise<boolean> {
    return argon2.needsRehash(hashedPassword, this.options);
  }

  private createDummyPasswordHash(): Promise<string> {
    return argon2.hash(randomBytes(32).toString('hex'), this.options);
  }
}
