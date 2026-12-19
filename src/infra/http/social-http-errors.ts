import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  PostForbiddenError,
  PostNotFoundError,
  ProfileNotFoundError,
} from '../../application/errors/post-errors.js';
import { ImageStorageUnavailableError } from '../../application/storage/image-storage.js';

export function throwSocialError(error: Error): never {
  if (error instanceof PostForbiddenError)
    throw new ForbiddenException(error.message);
  if (
    error instanceof PostNotFoundError ||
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
