export class CommentNotFoundError extends Error {
  constructor() {
    super('Comment not found');
  }
}

export class CommentForbiddenError extends Error {
  constructor() {
    super('Only the comment author can delete it');
  }
}
