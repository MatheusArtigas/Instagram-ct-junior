import { Inject, Injectable } from '@nestjs/common';
import { type Either, left, right } from '../../core/either.js';
import { ProfileNotFoundError } from '../errors/post-errors.js';
import type { PublicProfile } from '../repositories/profile-discovery-repository.js';
import { ProfileRepository } from '../repositories/profile-repository.js';

@Injectable()
export class GetUserInfo {
  constructor(
    @Inject(ProfileRepository) private readonly profiles: ProfileRepository,
  ) {}

  async execute(userId: string): Promise<Either<Error, PublicProfile>> {
    const profile = await this.profiles.findByUserId(userId);
    if (!profile) return left(new ProfileNotFoundError());

    const { username, displayName, bio, avatarUrl, avatarKey } = profile;
    return right({
      userId: profile.userId,
      username,
      displayName,
      bio,
      avatarUrl,
      avatarKey,
    });
  }
}
