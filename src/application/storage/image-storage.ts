export type ImageType = 'image/png' | 'image/jpeg' | 'image/webp';

export const maxImageBytes = 5 * 1024 * 1024;

export abstract class ImageStorage {
  abstract ensureAvailable(): void;
  abstract put(
    key: string,
    bytes: Uint8Array,
    contentType: ImageType,
  ): Promise<void>;
  abstract remove(key: string): Promise<void>;
  abstract url(key: string): Promise<string>;
}

export class ImageStorageUnavailableError extends Error {
  constructor(options?: ErrorOptions) {
    super('Image storage is unavailable', options);
  }
}

export class InvalidImageError extends Error {
  constructor() {
    super('Send a PNG, JPEG or WebP image up to 5 MB');
  }
}
