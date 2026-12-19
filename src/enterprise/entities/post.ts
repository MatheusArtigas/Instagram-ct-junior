import { randomUUID } from 'node:crypto';
import { type Either, left, right } from '../../core/either.js';

export interface PostSnapshot {
  id: string;
  userId: string;
  createdAt: Date;
  description: string | null;
  imageKey: string;
}

export class Post {
  private constructor(private readonly state: PostSnapshot) {}

  static validateDescription(value: unknown): Either<Error, string | null> {
    if (
      value === null ||
      (typeof value === 'string' && !value.includes('\0'))
    ) {
      return right(value);
    }
    return left(
      new Error('Description must be a string or null without NUL characters'),
    );
  }

  static create(
    userId: string,
    description: string | null,
    imageKey: string,
  ): Post {
    return new Post({
      id: randomUUID(),
      userId,
      description,
      imageKey,
      createdAt: new Date(),
    });
  }

  toJSON(): PostSnapshot {
    return { ...this.state, createdAt: new Date(this.state.createdAt) };
  }
}
