import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImageStorageUnavailableError } from '../../application/storage/image-storage.js';
import { createImageStorage } from './r2-image-storage.js';

const env = {
  R2_ENDPOINT: 'https://example.r2.cloudflarestorage.com',
  R2_BUCKET: 'instagram-test',
  R2_ACCESS_KEY_ID: 'test-access-key',
  R2_SECRET_ACCESS_KEY: 'test-secret',
};

afterEach(() => vi.restoreAllMocks());

describe('R2 image storage', () => {
  it('keeps storage unavailable when all variables are absent', () => {
    expect(() => createImageStorage({}).ensureAvailable()).toThrow(
      ImageStorageUnavailableError,
    );
  });

  it('rejects partial configuration and non-R2 endpoints', () => {
    expect(() =>
      createImageStorage({ ...env, R2_SECRET_ACCESS_KEY: '' }),
    ).toThrow('Missing R2 configuration: R2_SECRET_ACCESS_KEY');
    expect(() =>
      createImageStorage({ ...env, R2_ENDPOINT: 'https://example.org' }),
    ).toThrow('R2_ENDPOINT must be a Cloudflare R2 S3 API endpoint');
  });

  it('sends the post or avatar image to the configured bucket', async () => {
    const send = vi
      .spyOn(S3Client.prototype, 'send')
      .mockResolvedValue(undefined);
    const storage = createImageStorage(env);
    const bytes = Uint8Array.of(1, 2, 3);
    await storage.put('image.png', bytes, 'image/png');
    await storage.remove('image.png');

    const [put, remove] = send.mock.calls.map(([command]) => command);
    expect(put).toBeInstanceOf(PutObjectCommand);
    expect(put.input).toEqual({
      Bucket: env.R2_BUCKET,
      Key: 'image.png',
      Body: bytes,
      ContentType: 'image/png',
    });
    expect(remove).toBeInstanceOf(DeleteObjectCommand);
    expect(remove.input).toEqual({ Bucket: env.R2_BUCKET, Key: 'image.png' });
  });

  it('creates a temporary read URL for the configured bucket', async () => {
    const storage = createImageStorage(env);
    const url = new URL(await storage.url('image.png'));
    expect(url.origin).toBe(env.R2_ENDPOINT);
    expect(url.pathname).toBe('/instagram-test/image.png');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('900');
    expect(url.searchParams.has('X-Amz-Signature')).toBe(true);
  });
});
