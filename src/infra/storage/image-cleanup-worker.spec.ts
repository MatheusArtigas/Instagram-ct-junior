import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ImageStorage } from '../../application/storage/image-storage.js';
import type { ImageCleanupJob } from '../database/image-cleanup-queue.js';
import { ImageCleanupWorker } from './image-cleanup-worker.js';

function setup() {
  const queue = {
    claim: vi
      .fn<() => Promise<ImageCleanupJob | null>>()
      .mockResolvedValue(null),
    complete: vi.fn().mockResolvedValue(undefined),
    retry: vi.fn().mockResolvedValue(undefined),
    requeueAbandonedUploads: vi.fn().mockResolvedValue(undefined),
  };
  const remove = vi.fn<ImageStorage['remove']>().mockResolvedValue(undefined);
  const listUploadKeys = vi
    .fn<ImageStorage['listUploadKeys']>()
    .mockResolvedValue({ keys: [] });
  const worker = new ImageCleanupWorker(queue, {
    remove,
    listUploadKeys,
    put: vi.fn(),
    url: vi.fn(),
  });
  return { worker, queue, remove, listUploadKeys };
}

const job = {
  objectKey: 'old-image.png',
  attempts: 1,
  leaseToken: 'first-lease',
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('ImageCleanupWorker', () => {
  it('defers a failed deletion, then completes the job after a successful retry', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    const { worker, queue, remove } = setup();
    const retried = { ...job, leaseToken: 'next-lease', attempts: 2 };
    queue.claim.mockResolvedValueOnce(job).mockResolvedValueOnce(retried);
    remove.mockRejectedValueOnce(new Error('R2 unavailable'));

    expect(await worker.processNext()).toBe(true);
    expect(queue.claim).toHaveBeenCalledWith(60);
    expect(remove).toHaveBeenCalledWith(job.objectKey, expect.any(AbortSignal));
    expect(queue.retry).toHaveBeenCalledWith(job, 5);
    expect(queue.complete).not.toHaveBeenCalled();

    expect(await worker.processNext()).toBe(true);
    expect(queue.complete).toHaveBeenCalledWith(retried);
    expect(await worker.processNext()).toBe(false);
  });

  it('increases retry delays up to the hourly cap', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    const { worker, queue, remove } = setup();
    const second = { ...job, attempts: 2 };
    const later = { ...job, attempts: 20 };
    queue.claim.mockResolvedValueOnce(second).mockResolvedValueOnce(later);
    remove.mockRejectedValue(new Error('R2 unavailable'));

    await worker.processNext();
    await worker.processNext();
    expect(queue.retry).toHaveBeenNthCalledWith(1, second, 10);
    expect(queue.retry).toHaveBeenNthCalledWith(2, later, 3600);
  });

  it('waits for an in-flight deletion and stops polling on shutdown', async () => {
    vi.useFakeTimers();
    const { worker, queue, remove } = setup();
    queue.claim.mockResolvedValueOnce(job);
    let finishDeletion!: () => void;
    const deletion = new Promise<void>((resolve) => {
      finishDeletion = resolve;
    });
    remove.mockReturnValueOnce(deletion);

    worker.start();
    worker.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(remove).toHaveBeenCalledTimes(1);
    const shutdown = worker.onModuleDestroy();
    expect(queue.complete).not.toHaveBeenCalled();
    finishDeletion();
    await shutdown;
    expect(queue.complete).toHaveBeenCalledWith(job);
    await vi.advanceTimersByTimeAsync(2000);
    expect(queue.claim).toHaveBeenCalledTimes(1);
  });

  it('passes each storage page to the queue to recover late uploads', async () => {
    vi.useFakeTimers();
    const { worker, queue, listUploadKeys } = setup();
    listUploadKeys
      .mockResolvedValueOnce({ keys: ['uploads/late.png'], nextCursor: 'next' })
      .mockResolvedValueOnce({ keys: ['uploads/another.png'] });

    worker.start();
    try {
      await vi.advanceTimersByTimeAsync(1000);
      expect(listUploadKeys).toHaveBeenNthCalledWith(
        1,
        undefined,
        expect.any(AbortSignal),
      );
      expect(listUploadKeys).toHaveBeenNthCalledWith(
        2,
        'next',
        expect.any(AbortSignal),
      );
      expect(queue.requeueAbandonedUploads).toHaveBeenNthCalledWith(1, [
        'uploads/late.png',
      ]);
      expect(queue.requeueAbandonedUploads).toHaveBeenNthCalledWith(2, [
        'uploads/another.png',
      ]);
      await vi.advanceTimersByTimeAsync(5000);
      expect(listUploadKeys).toHaveBeenCalledTimes(2);
    } finally {
      await worker.onModuleDestroy();
    }
  });
});
