export abstract class ProfileAvatarRepository {
  /** Consumes the image reservation, updates the avatar, and queues the old key atomically. */
  abstract replaceAvatar(userId: string, key: string): Promise<boolean>;
}
