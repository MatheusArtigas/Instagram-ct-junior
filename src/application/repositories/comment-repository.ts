import type { CommentSnapshot } from '../../enterprise/entities/comment.js';

export abstract class CommentRepository {
  abstract createComment(comment: CommentSnapshot): Promise<boolean>;
  abstract findCommentAuthor(
    postId: string,
    id: string,
  ): Promise<string | null>;
  abstract deleteComment(
    postId: string,
    id: string,
    userId: string,
  ): Promise<boolean>;
}
