import { type Either, left, right } from '../../src/core/either.js';
import type { User } from '../../src/enterprise/entities/user.js';
import type { Profile } from '../../src/enterprise/entities/profile.js';
import {
  RegistrationRepository,
  type RegistrationConflict,
} from '../../src/application/repositories/registration-repository.js';
import {
  EmailAlreadyInUseError,
  UsernameAlreadyInUseError,
} from '../../src/application/errors/registration-errors.js';

/** Test double only: production adapters must use a transaction and unique constraints. */
export class InMemoryRegistrationRepository extends RegistrationRepository {
  readonly users: User[] = [];
  readonly profiles: Profile[] = [];
  failure: Error | null = null;

  async existsByEmail(email: string): Promise<boolean> {
    return this.users.some((user) => user.email === email);
  }

  async existsByUsername(username: string): Promise<boolean> {
    return this.profiles.some((profile) => profile.username === username);
  }

  async create(
    user: User,
    profile: Profile,
  ): Promise<Either<RegistrationConflict, void>> {
    if (this.failure) throw this.failure;
    // No await between conflict checks and writes: the test double commits the pair together.
    if (this.users.some((existing) => existing.email === user.email)) {
      return left(new EmailAlreadyInUseError());
    }
    if (
      this.profiles.some((existing) => existing.username === profile.username)
    ) {
      return left(new UsernameAlreadyInUseError());
    }
    if (
      profile.userId !== user.id ||
      this.users.some((existing) => existing.id === user.id) ||
      this.profiles.some(
        (existing) => existing.id === profile.id || existing.userId === user.id,
      )
    ) {
      throw new Error('Invalid registration identity');
    }
    this.users.push(user);
    this.profiles.push(profile);
    return right(undefined);
  }
}
