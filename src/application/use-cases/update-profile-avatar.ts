import { Inject, Injectable } from '@nestjs/common';
import { type Either, left, right } from '../../core/either.js';
import { ProfileNotFoundError } from '../errors/post-errors.js';
import { ProfileAvatarRepository } from '../repositories/profile-avatar-repository.js';
import { StoreImage } from '../storage/store-image.js';

@Injectable()
export class UpdateProfileAvatar {
  constructor(
    @Inject(ProfileAvatarRepository)
    private readonly profiles: ProfileAvatarRepository,
    @Inject(StoreImage) private readonly storeImage: StoreImage,
  ) {}

  async execute(userId: string, image?: Buffer): Promise<Either<Error, void>> {
    const stored = await this.storeImage.execute(image);
    if (stored.isLeft()) return left(stored.value);
    if (!(await this.profiles.replaceAvatar(userId, stored.value))) {
      return left(new ProfileNotFoundError());
    }
    return right(undefined);
  }
}
