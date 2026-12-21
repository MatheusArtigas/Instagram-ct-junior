import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { OnModuleDestroy } from '@nestjs/common';
import {
  ImageStorage,
  ImageStorageUnavailableError,
  type ImageType,
} from '../../application/storage/image-storage.js';
import { UnavailableImageStorage } from './unavailable-image-storage.js';

const imageUrlLifetimeSeconds = 15 * 60;

export function createImageStorage(env: NodeJS.ProcessEnv): ImageStorage {
  const endpoint = env.R2_ENDPOINT?.trim();
  const bucket = env.R2_BUCKET?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();

  if (!endpoint && !bucket && !accessKeyId && !secretAccessKey) {
    return new UnavailableImageStorage();
  }
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    const missing = Object.entries({
      R2_ENDPOINT: endpoint,
      R2_BUCKET: bucket,
      R2_ACCESS_KEY_ID: accessKeyId,
      R2_SECRET_ACCESS_KEY: secretAccessKey,
    })
      .filter(([, value]) => !value)
      .map(([name]) => name);
    throw new Error(`Missing R2 configuration: ${missing.join(', ')}`);
  }

  const url = URL.parse(endpoint);
  if (
    !url ||
    url.protocol !== 'https:' ||
    !url.hostname.endsWith('.r2.cloudflarestorage.com') ||
    url.port ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error('R2_ENDPOINT must be a Cloudflare R2 S3 API endpoint');
  }

  const client = new S3Client({
    endpoint: url.origin,
    region: 'auto',
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  return new R2ImageStorage(client, bucket);
}

class R2ImageStorage extends ImageStorage implements OnModuleDestroy {
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
  ) {
    super();
  }

  ensureAvailable(): void {
    // This adapter is created only when the R2 configuration is complete.
  }

  async put(
    key: string,
    bytes: Uint8Array,
    contentType: ImageType,
  ): Promise<void> {
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: bytes,
          ContentType: contentType,
        }),
      );
    } catch (cause) {
      throw new ImageStorageUnavailableError({ cause });
    }
  }

  async remove(key: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch (cause) {
      throw new ImageStorageUnavailableError({ cause });
    }
  }

  async url(key: string): Promise<string> {
    try {
      return await getSignedUrl(
        this.client,
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
        { expiresIn: imageUrlLifetimeSeconds },
      );
    } catch (cause) {
      throw new ImageStorageUnavailableError({ cause });
    }
  }

  onModuleDestroy(): void {
    this.client.destroy();
  }
}
