import { Inject, Injectable } from '@nestjs/common';
import { type Either, left, right } from '../../core/either.js';
import {
  Comment,
  type CommentSnapshot,
} from '../../enterprise/entities/comment.js';
import { PostNotFoundError } from '../errors/post-errors.js';
import { CommentRepository } from '../repositories/comment-repository.js';

@Injectable()
export class CreateComment {
  constructor(
    @Inject(CommentRepository) private readonly comments: CommentRepository,
  ) {}

  async execute(
    postId: string,
    userId: string,
    text: unknown,
  ): Promise<Either<Error, CommentSnapshot>> {
    const comment = Comment.create(postId, userId, text);
    if (comment.isLeft()) return left(comment.value);

    const snapshot = comment.value.toJSON();
    if (!(await this.comments.createComment(snapshot))) {
      return left(new PostNotFoundError());
    }
    return right(snapshot);
  }
}
