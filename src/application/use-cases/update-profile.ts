import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { type Either, left, right } from '../../core/either.js';
import { Profile } from '../../enterprise/entities/profile.js';
import { ProfileNotFoundError } from '../errors/post-errors.js';
import { UsernameAlreadyInUseError } from '../errors/registration-errors.js';
import {
  ProfileRepository,
  type ProfileChanges,
} from '../repositories/profile-repository.js';

const updateProfileSchema = z
  .strictObject({
    username: z.string().optional(),
    displayName: z.string().optional(),
    bio: z.string().nullable().optional(),
  })
  .refine(
    ({ username, displayName, bio }) =>
      username !== undefined || displayName !== undefined || bio !== undefined,
    { message: 'Send at least one of username, displayName or bio' },
  );

@Injectable()
export class UpdateProfile {
  constructor(
    @Inject(ProfileRepository) private readonly profiles: ProfileRepository,
  ) {}

  async execute(userId: string, body: unknown): Promise<Either<Error, void>> {
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success)
      return left(new Error(parsed.error.issues[0]?.message));
    const { username, displayName, bio } = parsed.data;

    const snapshot = await this.profiles.findByUserId(userId);
    if (!snapshot) return left(new ProfileNotFoundError());
    const restored = Profile.restore(snapshot);
    if (restored.isLeft()) throw restored.value;
    const profile = restored.value;
    const changes: ProfileChanges = {};
    if (username !== undefined) {
      const result = profile.changeUsername(username);
      if (result.isLeft()) return left(result.value);
      changes.username = profile.username;
    }
    if (displayName !== undefined) {
      const result = profile.rename(displayName);
      if (result.isLeft()) return left(result.value);
      changes.displayName = profile.displayName;
    }
    if (bio !== undefined) {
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
