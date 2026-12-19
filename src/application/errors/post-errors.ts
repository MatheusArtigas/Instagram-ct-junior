export class PostNotFoundError extends Error {
  constructor() {
    super('Post not found');
  }
}

export class PostForbiddenError extends Error {
  constructor() {
    super('Post belongs to another user');
  }
}

export class ProfileNotFoundError extends Error {
  constructor() {
    super('Profile not found');
  }
}
