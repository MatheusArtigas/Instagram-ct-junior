import type { ProfileSnapshot } from '../../enterprise/entities/profile.js';

export type ProfileChanges = Partial<
  Pick<ProfileSnapshot, 'username' | 'displayName' | 'bio'>
>;

export abstract class ProfileRepository {
  abstract findByUserId(
    userId: string,
  ): Promise<(ProfileSnapshot & { avatarKey?: string | null }) | null>;
  abstract usernameTakenByAnotherUser(
    username: string,
    userId: string,
  ): Promise<boolean>;
  abstract update(
    userId: string,
    changes: ProfileChanges,
  ): Promise<'updated' | 'not-found' | 'username-conflict'>;
}
