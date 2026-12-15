import { Inject, Injectable } from '@nestjs/common';
import { type Either, left, right } from '../../core/either.js';
import { User } from '../../enterprise/entities/user.js';
import {
  Profile,
  type ProfileSnapshot,
} from '../../enterprise/entities/profile.js';
import { PasswordHasher } from '../cryptography/password-hasher.js';
import { RegistrationRepository } from '../repositories/registration-repository.js';
import {
  EmailAlreadyInUseError,
  InvalidPasswordError,
  InvalidRegistrationDataError,
  UsernameAlreadyInUseError,
} from '../errors/registration-errors.js';

export interface RegisterUserRequest {
  email: string;
  password: string;
  username: string;
  displayName: string;
}

export interface RegisterUserResponse {
  user: {
    id: string;
    email: string;
    createdAt: Date;
    updatedAt: Date;
  };
  profile: ProfileSnapshot;
}

@Injectable()
export class RegisterUser {
  constructor(
    @Inject(RegistrationRepository)
    private readonly registrationRepository: RegistrationRepository,
    @Inject(PasswordHasher)
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async execute(
    request: RegisterUserRequest,
  ): Promise<Either<Error, RegisterUserResponse>> {
    if (!request || typeof request !== 'object') {
      return left(new InvalidRegistrationDataError());
    }
    const {
      email: inputEmail,
      password,
      username: inputUsername,
      displayName,
    } = request;
    if (
      typeof inputEmail !== 'string' ||
      typeof password !== 'string' ||
      typeof inputUsername !== 'string' ||
      typeof displayName !== 'string'
    ) {
      return left(new InvalidRegistrationDataError());
    }
    const passwordLength = Array.from(password).length;
    if (
      passwordLength < 6 ||
      passwordLength > 60 ||
      !/[\p{P}\p{S}]/u.test(password)
    ) {
      return left(new InvalidPasswordError());
    }

    const email = User.validateEmail(inputEmail);
    if (email.isLeft()) return left(email.value);
    const username = inputUsername.toLowerCase();

    if (await this.registrationRepository.existsByEmail(email.value)) {
      return left(new EmailAlreadyInUseError());
    }
    if (await this.registrationRepository.existsByUsername(username)) {
      return left(new UsernameAlreadyInUseError());
    }

    const passwordHash = await this.passwordHasher.hash(password);
    const user = User.create({ email: email.value, passwordHash });
    if (user.isLeft()) return left(user.value);

    const profile = Profile.create({
      userId: user.value.id,
      username,
      displayName,
    });
    if (profile.isLeft()) return left(profile.value);

    const saved = await this.registrationRepository.create(
      user.value,
      profile.value,
    );
    if (saved.isLeft()) return left(saved.value);

    return right({
      user: {
        id: user.value.id,
        email: user.value.email,
        createdAt: user.value.createdAt,
        updatedAt: user.value.updatedAt,
      },
      profile: profile.value.toJSON(),
    });
  }
}
