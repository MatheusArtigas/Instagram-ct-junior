export abstract class ImageUploadRepository {
  abstract reserveUpload(key: string): Promise<void>;
}
