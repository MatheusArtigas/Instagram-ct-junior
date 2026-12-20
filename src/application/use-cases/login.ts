import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { type Either, left, right } from '../../core/either.js';
import { User } from '../../enterprise/entities/user.js';
import { AccessTokenSigner } from '../cryptography/access-token-signer.js';
import { PasswordVerifier } from '../cryptography/password-verifier.js';
import { LoginRepository } from '../repositories/login-repository.js';

const loginSchema = z.object({
  email: z.string(),
  password: z
    .string()
    .refine((password) => password.length > 0 && password.length <= 120),
});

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
    const parsed = loginSchema.safeParse(input);
    if (!parsed.success) {
      return left(new InvalidCredentialsError());
    }

    const { password } = parsed.data;
    const email = User.validateEmail(parsed.data.email);
    if (email.isLeft()) {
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
