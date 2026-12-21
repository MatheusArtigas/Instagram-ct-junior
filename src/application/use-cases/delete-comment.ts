import { Inject, Injectable } from '@nestjs/common';
import { type Either, left, right } from '../../core/either.js';
import {
  CommentForbiddenError,
  CommentNotFoundError,
} from '../errors/comment-errors.js';
import { CommentRepository } from '../repositories/comment-repository.js';

@Injectable()
export class DeleteComment {
  constructor(
    @Inject(CommentRepository) private readonly comments: CommentRepository,
  ) {}

  async execute(
    postId: string,
    id: string,
    userId: string,
  ): Promise<Either<Error, void>> {
    const author = await this.comments.findCommentAuthor(postId, id);
    if (author === null) return left(new CommentNotFoundError());
    if (author !== userId) return left(new CommentForbiddenError());
    if (!(await this.comments.deleteComment(postId, id, userId))) {
      return left(new CommentNotFoundError());
    }
    return right(undefined);
  }
}
