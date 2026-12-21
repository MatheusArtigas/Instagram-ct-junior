import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  CommentForbiddenError,
  CommentNotFoundError,
} from '../../application/errors/comment-errors.js';
import {
  PostForbiddenError,
  PostNotFoundError,
  ProfileNotFoundError,
} from '../../application/errors/post-errors.js';
import { ImageStorageUnavailableError } from '../../application/storage/image-storage.js';

export function throwSocialError(error: Error): never {
  if (
    error instanceof PostForbiddenError ||
    error instanceof CommentForbiddenError
  )
    throw new ForbiddenException(error.message);
  if (
    error instanceof PostNotFoundError ||
    error instanceof CommentNotFoundError ||
    error instanceof ProfileNotFoundError
  ) {
    throw new NotFoundException(error.message);
  }
  throw new BadRequestException(error.message);
}

export async function withImageStorage<T>(
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof ImageStorageUnavailableError) {
      throw new ServiceUnavailableException(error.message);
    }
    throw error;
  }
}
