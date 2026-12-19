import { Inject, Injectable } from '@nestjs/common';
import { type Either, left, right } from '../../core/either.js';
import { ProfileNotFoundError } from '../errors/post-errors.js';
import { ProfileAvatarRepository } from '../repositories/profile-avatar-repository.js';
import { ImageStorage } from '../storage/image-storage.js';
import { StoreImage } from '../storage/store-image.js';

@Injectable()
export class UpdateProfileAvatar {
  constructor(
    @Inject(ProfileAvatarRepository)
    private readonly profiles: ProfileAvatarRepository,
    @Inject(StoreImage) private readonly storeImage: StoreImage,
    @Inject(ImageStorage) private readonly storage: ImageStorage,
  ) {}

  async execute(userId: string, image?: Buffer): Promise<Either<Error, void>> {
    const stored = await this.storeImage.execute(image);
    if (stored.isLeft()) return left(stored.value);
    let replacement: Awaited<
      ReturnType<ProfileAvatarRepository['replaceAvatar']>
    >;
    try {
      replacement = await this.profiles.replaceAvatar(userId, stored.value);
    } catch (error) {
      try {
        await this.storage.remove(stored.value);
      } catch (cleanupError) {
        throw new AggregateError(
          [error, cleanupError],
          'Could not update profile or remove its new image',
        );
      }
      throw error;
    }
    if (!replacement) {
      await this.storage.remove(stored.value);
      return left(new ProfileNotFoundError());
    }
    if (replacement.previousKey)
      await this.storage.remove(replacement.previousKey);
    return right(undefined);
  }
}
