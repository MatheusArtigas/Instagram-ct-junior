import { Inject, Injectable } from '@nestjs/common';
import { type Either, left, right } from '../../core/either.js';
import {
  PostForbiddenError,
  PostNotFoundError,
} from '../errors/post-errors.js';
import { PostRepository } from '../repositories/post-repository.js';
import { ImageStorage } from '../storage/image-storage.js';

@Injectable()
export class DeletePost {
  constructor(
    @Inject(PostRepository) private readonly posts: PostRepository,
    @Inject(ImageStorage) private readonly storage: ImageStorage,
  ) {}

  async execute(id: string, userId: string): Promise<Either<Error, void>> {
    const post = await this.posts.findById(id);
    if (!post) return left(new PostNotFoundError());
    if (post.userId !== userId) return left(new PostForbiddenError());
    this.storage.ensureAvailable();
    if (!(await this.posts.delete(id, userId)))
      return left(new PostNotFoundError());
    await this.storage.remove(post.imageKey);
    return right(undefined);
  }
}
