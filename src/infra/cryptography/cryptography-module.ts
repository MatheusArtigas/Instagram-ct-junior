import { Module } from '@nestjs/common';
import { PasswordHasher } from '../../application/cryptography/password-hasher.js';
import { PasswordVerifier } from '../../application/cryptography/password-verifier.js';
import { AccessTokenSigner } from '../../application/cryptography/access-token-signer.js';
import { Argon2PasswordHasher } from './argon2-password-hasher.js';
import { JwtAccessTokens } from './jwt-access-tokens.js';

@Module({
  providers: [
    Argon2PasswordHasher,
    JwtAccessTokens,
    { provide: PasswordHasher, useExisting: Argon2PasswordHasher },
    { provide: PasswordVerifier, useExisting: Argon2PasswordHasher },
    { provide: AccessTokenSigner, useExisting: JwtAccessTokens },
  ],
  exports: [
    PasswordHasher,
    PasswordVerifier,
    AccessTokenSigner,
    JwtAccessTokens,
  ],
})
export class CryptographyModule {}
