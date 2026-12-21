export abstract class ProfileAvatarRepository {
  /** Updates the avatar and enqueues the old key atomically if the profile exists. */
  abstract replaceAvatar(userId: string, key: string): Promise<boolean>;
}
