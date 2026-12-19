import { Injectable } from '@nestjs/common';
import {
  ImageStorage,
  ImageStorageUnavailableError,
} from '../../application/storage/image-storage.js';

@Injectable()
export class UnavailableImageStorage extends ImageStorage {
  ensureAvailable(): never {
    throw new ImageStorageUnavailableError();
  }

  put(): Promise<void> {
    return Promise.reject(new ImageStorageUnavailableError());
  }

  remove(): Promise<void> {
    return Promise.reject(new ImageStorageUnavailableError());
  }

  url(): Promise<string> {
    return Promise.reject(new ImageStorageUnavailableError());
  }
}
