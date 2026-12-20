import { Inject, Injectable } from '@nestjs/common';
import { type Either, left, right } from '../../core/either.js';
import { Profile } from '../../enterprise/entities/profile.js';
import { ProfileNotFoundError } from '../errors/post-errors.js';
import { UsernameAlreadyInUseError } from '../errors/registration-errors.js';
import {
  ProfileRepository,
  type ProfileChanges,
} from '../repositories/profile-repository.js';

@Injectable()
export class UpdateProfile {
  constructor(
    @Inject(ProfileRepository) private readonly profiles: ProfileRepository,
  ) {}

  async execute(userId: string, body: unknown): Promise<Either<Error, void>> {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return left(new Error('Send a profile object'));
    }
    const keys = Object.keys(body);
    if (
      keys.length === 0 ||
      keys.some((key) => !['username', 'displayName', 'bio'].includes(key))
    ) {
      return left(
        new Error('Send at least one of username, displayName or bio'),
      );
    }
    const { username, displayName, bio } = body as Record<string, unknown>;
    if (
      ('username' in body && typeof username !== 'string') ||
      ('displayName' in body && typeof displayName !== 'string') ||
      ('bio' in body && bio !== null && typeof bio !== 'string')
    ) {
      return left(
        new Error(
          'Username and display name must be strings, and bio must be a string or null',
        ),
      );
    }

    const snapshot = await this.profiles.findByUserId(userId);
    if (!snapshot) return left(new ProfileNotFoundError());
    const restored = Profile.restore(snapshot);
    if (restored.isLeft()) throw restored.value;
    const profile = restored.value;
    const changes: ProfileChanges = {};
    if (typeof username === 'string') {
      const result = profile.changeUsername(username);
      if (result.isLeft()) return left(result.value);
      changes.username = profile.username;
    }
    if (typeof displayName === 'string') {
      const result = profile.rename(displayName);
      if (result.isLeft()) return left(result.value);
      changes.displayName = profile.displayName;
    }
    if (typeof bio === 'string' || bio === null) {
      const result = profile.updateBio(bio);
      if (result.isLeft()) return left(result.value);
      changes.bio = profile.bio;
    }

    if (
      changes.username !== undefined &&
      changes.username !== snapshot.username &&
      (await this.profiles.usernameTakenByAnotherUser(changes.username, userId))
    ) {
      return left(new UsernameAlreadyInUseError());
    }

    const outcome = await this.profiles.update(userId, changes);
    if (outcome === 'not-found') return left(new ProfileNotFoundError());
    if (outcome === 'username-conflict')
      return left(new UsernameAlreadyInUseError());
    return right(undefined);
  }
}
