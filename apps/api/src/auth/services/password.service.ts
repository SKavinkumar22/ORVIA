import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';

@Injectable()
export class PasswordService {
  private dummyHashPromise?: Promise<string>;

  async hash(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
      hashLength: 32,
    });
  }

  async verify(
    passwordHash: string,
    password: string,
  ): Promise<boolean> {
    return argon2.verify(passwordHash, password);
  }

  async verifyDummy(password: string): Promise<void> {
    this.dummyHashPromise ??= this.hash(
      randomBytes(32).toString('hex'),
    );

    const dummyHash = await this.dummyHashPromise;

    await this.verify(dummyHash, password);
  }
}