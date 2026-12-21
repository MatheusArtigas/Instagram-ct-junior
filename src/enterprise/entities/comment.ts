import { randomUUID } from 'node:crypto';
import { type Either, left, right } from '../../core/either.js';

export const maxCommentLength = 500;

export interface CommentSnapshot {
  id: string;
  postId: string;
  userId: string;
  text: string;
  createdAt: Date;
}

export class Comment {
  private constructor(private readonly state: CommentSnapshot) {}

  static create(
    postId: string,
    userId: string,
    value: unknown,
  ): Either<Error, Comment> {
    const text = typeof value === 'string' ? value.trim() : '';
    if (
      !text ||
      Array.from(text).length > maxCommentLength ||
      /[\0\uD800-\uDFFF]/u.test(text)
    ) {
      return left(
        new Error(
          `Comment must contain 1 to ${maxCommentLength} valid characters`,
        ),
      );
    }
    return right(
      new Comment({
        id: randomUUID(),
        postId,
        userId,
        text,
        createdAt: new Date(),
      }),
    );
  }

  toJSON(): CommentSnapshot {
    return { ...this.state, createdAt: new Date(this.state.createdAt) };
  }
}
