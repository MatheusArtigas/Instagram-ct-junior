import type { PostSnapshot } from '../../enterprise/entities/post.js';

export interface PostPage {
  offset: number;
  limit: number;
}

export abstract class PostRepository {
  /** Creates the post and consumes its pending image reservation atomically. */
  abstract create(post: PostSnapshot): Promise<void>;
  abstract findById(id: string): Promise<PostSnapshot | null>;
  abstract list(userId?: string, page?: PostPage): Promise<PostSnapshot[]>;
  abstract updateDescription(
    id: string,
    userId: string,
    description: string | null,
  ): Promise<boolean>;
  /** Deletes the post and enqueues its image key atomically. */
  abstract delete(id: string, userId: string): Promise<boolean>;
}
