import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ImageStorage } from '../../application/storage/image-storage.js';
import { ImageCleanupQueue } from '../database/image-cleanup-queue.js';

const pollDelayMs = 1_000;
const leaseSeconds = 60;
const storageTimeoutMs = 20_000;
const sweepIntervalMs = 60 * 60 * 1000;
const initialRetrySeconds = 5;
const maxRetrySeconds = 3_600;

@Injectable()
export class ImageCleanupWorker implements OnModuleDestroy {
  private readonly logger = new Logger(ImageCleanupWorker.name);
  private running = false;
  private timer?: ReturnType<typeof setTimeout>;
  private inFlight?: Promise<void>;
  private nextSweepAt = 0;
  private sweepCursor?: string;

  constructor(
    @Inject(ImageCleanupQueue) private readonly queue: ImageCleanupQueue,
    @Inject(ImageStorage) private readonly storage: ImageStorage,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.schedule(0);
  }

  async onModuleDestroy(): Promise<void> {
    this.running = false;
    clearTimeout(this.timer);
    await this.inFlight;
  }

  private schedule(delayMs: number): void {
    if (!this.running) return;
    this.timer = setTimeout(() => {
      this.inFlight = this.poll();
    }, delayMs);
  }

  private async poll(): Promise<void> {
    let processed = false;
    try {
      processed = await this.processNext();
    } catch {
      this.logger.error('Could not process the image cleanup queue');
    }
    if (this.running && Date.now() >= this.nextSweepAt) {
      try {
        this.sweepCursor = await this.reconcileUploadPage(this.sweepCursor);
        this.nextSweepAt =
          Date.now() + (this.sweepCursor ? pollDelayMs : sweepIntervalMs);
      } catch {
        this.sweepCursor = undefined;
        this.nextSweepAt = Date.now() + sweepIntervalMs;
        this.logger.error(
          'Could not reconcile new uploads with the image cleanup queue',
        );
      }
    }
    this.schedule(processed ? 0 : pollDelayMs);
  }

  async processNext(): Promise<boolean> {
    const job = await this.queue.claim(leaseSeconds);
    if (!job) return false;

    try {
      await this.storage.remove(
        job.objectKey,
        AbortSignal.timeout(storageTimeoutMs),
      );
    } catch {
      const delaySeconds = Math.min(
        initialRetrySeconds * 2 ** (job.attempts - 1),
        maxRetrySeconds,
      );
      this.logger.warn(
        `Image cleanup failed for ${job.objectKey} on attempt ${job.attempts}`,
      );
      await this.queue.retry(job, delaySeconds);
      return true;
    }

    await this.queue.complete(job);
    return true;
  }

  async reconcileUploadPage(cursor?: string): Promise<string | undefined> {
    const { keys, nextCursor } = await this.storage.listUploadKeys(
      cursor,
      AbortSignal.timeout(storageTimeoutMs),
    );
    await this.queue.requeueAbandonedUploads(keys);
    return nextCursor;
  }
}
