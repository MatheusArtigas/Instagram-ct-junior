import { Inject, Injectable } from '@nestjs/common';
import { type Either, left, right } from '../../core/either.js';
import { User } from '../../enterprise/entities/user.js';
import { AccessTokenSigner } from '../cryptography/access-token-signer.js';
import { PasswordVerifier } from '../cryptography/password-verifier.js';
import { LoginRepository } from '../repositories/login-repository.js';

export class InvalidCredentialsError extends Error {
  constructor() {
    super('Invalid email or password');
  }
}

// Public dummy Argon2id hash with the same cost as registration.
const dummyHash =
  '$argon2id$v=19$m=19456,t=2,p=1$wOKgNckFGoNdTRomoaQ8YQ$LuH2tK0aa4GiJJ9aCM52tsKQAuKUb4y3eUXBgL2jVAQ';

@Injectable()
export class Login {
  constructor(
    @Inject(LoginRepository) private readonly users: LoginRepository,
    @Inject(PasswordVerifier) private readonly passwords: PasswordVerifier,
    @Inject(AccessTokenSigner) private readonly tokens: AccessTokenSigner,
  ) {}

  async execute(
    input: unknown,
  ): Promise<Either<InvalidCredentialsError, { accessToken: string }>> {
    if (
      !input ||
      typeof input !== 'object' ||
      !('email' in input) ||
      typeof input.email !== 'string' ||
      !('password' in input) ||
      typeof input.password !== 'string'
    ) {
      return left(new InvalidCredentialsError());
    }

    const { password } = input;
    const email = User.validateEmail(input.email);
    if (email.isLeft() || !password || password.length > 120) {
      return left(new InvalidCredentialsError());
    }

    const user = await this.users.findCredentialsByEmail(email.value);
    const matches = await this.passwords.verify(
      password,
      user?.passwordHash ?? dummyHash,
    );
    if (!user || !matches) return left(new InvalidCredentialsError());

    return right({ accessToken: this.tokens.sign(user.id) });
  }
}
