export abstract class ProfileAvatarRepository {
  abstract replaceAvatar(
    userId: string,
    key: string,
  ): Promise<{ previousKey: string | null } | null>;
}
