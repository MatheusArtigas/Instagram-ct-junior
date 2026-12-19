import { Inject, Injectable } from '@nestjs/common';
import { type Either, left, right } from '../../core/either.js';
import { Post } from '../../enterprise/entities/post.js';
import {
  PostForbiddenError,
  PostNotFoundError,
} from '../errors/post-errors.js';
import { PostRepository } from '../repositories/post-repository.js';

@Injectable()
export class EditPost {
  constructor(@Inject(PostRepository) private readonly posts: PostRepository) {}

  async execute(
    id: string,
    userId: string,
    description: unknown,
  ): Promise<Either<Error, void>> {
    const post = await this.posts.findById(id);
    if (!post) return left(new PostNotFoundError());
    if (post.userId !== userId) return left(new PostForbiddenError());
    const valid = Post.validateDescription(description);
    if (valid.isLeft()) return left(valid.value);
    if (!(await this.posts.updateDescription(id, userId, valid.value))) {
      return left(new PostNotFoundError());
    }
    return right(undefined);
  }
}
