export interface ImageCleanupJob {
  objectKey: string;
  attempts: number;
  leaseToken: string;
}

export abstract class ImageCleanupQueue {
  abstract claim(leaseSeconds: number): Promise<ImageCleanupJob | null>;
  abstract complete(job: ImageCleanupJob): Promise<void>;
  abstract retry(job: ImageCleanupJob, delaySeconds: number): Promise<void>;
  abstract requeueAbandonedUploads(keys: string[]): Promise<void>;
}
