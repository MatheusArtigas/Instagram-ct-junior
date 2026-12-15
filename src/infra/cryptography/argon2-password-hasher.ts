import { Injectable } from '@nestjs/common';
import { argon2id, hash, verify } from 'argon2';
import { PasswordHasher } from '../../application/cryptography/password-hasher.js';

@Injectable()
export class Argon2PasswordHasher extends PasswordHasher {
  verify(password: string, passwordHash: string): Promise<boolean> {
    return verify(passwordHash, password);
  }

  hash(password: string): Promise<string> {
    return hash(password, {
      type: argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
  }
}
