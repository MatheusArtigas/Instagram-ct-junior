export type ImageType = 'image/png' | 'image/jpeg' | 'image/webp';

export const maxImageBytes = 5 * 1024 * 1024;
export const managedImagePrefix = 'uploads/';

export abstract class ImageStorage {
  abstract put(
    key: string,
    bytes: Uint8Array,
    contentType: ImageType,
    signal?: AbortSignal,
  ): Promise<void>;
  abstract remove(key: string, signal?: AbortSignal): Promise<void>;
  abstract url(key: string): Promise<string>;
  abstract listUploadKeys(
    cursor?: string,
    signal?: AbortSignal,
  ): Promise<{ keys: string[]; nextCursor?: string }>;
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
