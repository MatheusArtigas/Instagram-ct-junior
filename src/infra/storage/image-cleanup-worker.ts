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
const deleteTimeoutMs = 20_000;
const initialRetrySeconds = 5;
const maxRetrySeconds = 3_600;

@Injectable()
export class ImageCleanupWorker implements OnModuleDestroy {
  private readonly logger = new Logger(ImageCleanupWorker.name);
  private running = false;
  private timer?: ReturnType<typeof setTimeout>;
  private inFlight?: Promise<void>;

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
    this.schedule(processed ? 0 : pollDelayMs);
  }

  async processNext(): Promise<boolean> {
    const job = await this.queue.claim(leaseSeconds);
    if (!job) return false;

    try {
      await this.storage.remove(
        job.objectKey,
        AbortSignal.timeout(deleteTimeoutMs),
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
}
