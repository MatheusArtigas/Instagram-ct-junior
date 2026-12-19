import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { type Either, left, right } from '../../core/either.js';
import {
  type ImageType,
  ImageStorage,
  InvalidImageError,
  maxImageBytes,
} from './image-storage.js';

import { isJpeg, isPng, isWebp } from './image-format.js';

function identifyImage(
  bytes: Buffer,
): { type: ImageType; extension: string } | null {
  if (isPng(bytes)) return { type: 'image/png', extension: 'png' };
  if (isJpeg(bytes)) return { type: 'image/jpeg', extension: 'jpg' };
  if (isWebp(bytes)) return { type: 'image/webp', extension: 'webp' };
  return null;
}

@Injectable()
export class StoreImage {
  constructor(@Inject(ImageStorage) private readonly storage: ImageStorage) {}

  async execute(bytes?: Buffer): Promise<Either<InvalidImageError, string>> {
    if (!bytes || bytes.length > maxImageBytes)
      return left(new InvalidImageError());
    const image = identifyImage(bytes);
    if (!image) return left(new InvalidImageError());
    const key = randomUUID() + '.' + image.extension;
    await this.storage.put(key, bytes, image.type);
    return right(key);
  }
}
