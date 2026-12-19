import { Inject, Injectable } from '@nestjs/common';
import { type Either, right } from '../../core/either.js';
import type { PostSnapshot } from '../../enterprise/entities/post.js';
import {
  type PostPage,
  PostRepository,
} from '../repositories/post-repository.js';

@Injectable()
export class ListPosts {
  constructor(@Inject(PostRepository) private readonly posts: PostRepository) {}

  async execute(
    userId?: string,
    page?: PostPage,
  ): Promise<Either<never, PostSnapshot[]>> {
    return right(await this.posts.list(userId, page));
  }
}
