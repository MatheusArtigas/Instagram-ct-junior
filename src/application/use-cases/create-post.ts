import { Inject, Injectable } from '@nestjs/common';
import { type Either, left, right } from '../../core/either.js';
import { Post, type PostSnapshot } from '../../enterprise/entities/post.js';
import { PostRepository } from '../repositories/post-repository.js';
import { StoreImage } from '../storage/store-image.js';

@Injectable()
export class CreatePost {
  constructor(
    @Inject(PostRepository) private readonly posts: PostRepository,
    @Inject(StoreImage) private readonly storeImage: StoreImage,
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
    await this.posts.create(post);
    return right(post);
  }
}
