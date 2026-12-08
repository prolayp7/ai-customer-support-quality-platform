import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

@Injectable()
export class PasswordService {

    private readonly options: argon2.HashOptions = {
        type: argon2.argon2id,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1,
    };

    async hashPassword(password: string): Promise<string> {
        return argon2.hash(password, this.options);
    }

    async verifyPassword(
        hashedPassword: string,
        plainPassword: string
    ): Promise<boolean> {
        return argon2.verify(hashedPassword, plainPassword);
    }

    async needsRehash(hashedPassword: string): Promise<boolean> {
        return argon2.needsRehash(hashedPassword, this.options);
    }
}