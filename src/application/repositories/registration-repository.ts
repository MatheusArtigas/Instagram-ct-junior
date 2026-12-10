import type { Either } from '../../core/either.js';
import type { User } from '../../enterprise/entities/user.js';
import type { Profile } from '../../enterprise/entities/profile.js';
import type {
  EmailAlreadyInUseError,
  UsernameAlreadyInUseError,
} from '../errors/registration-errors.js';

export type RegistrationConflict =
  EmailAlreadyInUseError | UsernameAlreadyInUseError;

export abstract class RegistrationRepository {
  abstract existsByEmail(email: string): Promise<boolean>;
  abstract existsByUsername(username: string): Promise<boolean>;

  /**
   * Persist both entities atomically or neither.
   * Enforce unique normalized email, username and profile owner at write time.
   * Return expected uniqueness conflicts, including concurrent registrations,
   * as Left. Unexpected infrastructure failures may reject the promise.
   */
  abstract create(
    user: User,
    profile: Profile,
  ): Promise<Either<RegistrationConflict, void>>;
}
