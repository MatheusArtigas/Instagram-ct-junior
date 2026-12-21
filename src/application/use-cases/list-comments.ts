import { Inject, Injectable } from '@nestjs/common';
import { type Either, left, right } from '../../core/either.js';
import type { CommentSnapshot } from '../../enterprise/entities/comment.js';
import { PostNotFoundError } from '../errors/post-errors.js';
import { CommentRepository } from '../repositories/comment-repository.js';

@Injectable()
export class ListComments {
  constructor(
    @Inject(CommentRepository) private readonly comments: CommentRepository,
  ) {}

  async execute(
    postId: string,
    limit: number,
    offset: number,
  ): Promise<Either<PostNotFoundError, CommentSnapshot[]>> {
    const comments = await this.comments.listComments(postId, limit, offset);
    if (comments === null) return left(new PostNotFoundError());
    return right(comments);
  }
}
