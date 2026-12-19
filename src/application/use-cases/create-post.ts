import { Inject, Injectable } from '@nestjs/common';
import { type Either, left, right } from '../../core/either.js';
import { Post, type PostSnapshot } from '../../enterprise/entities/post.js';
import { PostRepository } from '../repositories/post-repository.js';
import { ImageStorage } from '../storage/image-storage.js';
import { StoreImage } from '../storage/store-image.js';

@Injectable()
export class CreatePost {
  constructor(
    @Inject(PostRepository) private readonly posts: PostRepository,
    @Inject(StoreImage) private readonly storeImage: StoreImage,
    @Inject(ImageStorage) private readonly storage: ImageStorage,
  ) {}

  async execute(
    userId: string,
    description: unknown,
    image?: Buffer,
  ): Promise<Either<Error, PostSnapshot>> {
    const valid = Post.validateDescription(description);
    if (valid.isLeft()) return left(valid.value);
    const stored = await this.storeImage.execute(image);
    if (stored.isLeft()) return left(stored.value);
    const post = Post.create(userId, valid.value, stored.value).toJSON();
    try {
      await this.posts.create(post);
    } catch (error) {
      try {
        await this.storage.remove(post.imageKey);
      } catch (cleanupError) {
        throw new AggregateError(
          [error, cleanupError],
          'Could not create post or remove its image',
        );
      }
      throw error;
    }
    return right(post);
  }
}
