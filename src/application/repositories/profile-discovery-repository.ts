export interface PublicProfile {
  userId: string;
  username: string;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
  avatarKey?: string | null;
}

export abstract class ProfileDiscoveryRepository {
  abstract findByUsername(username: string): Promise<PublicProfile | null>;
  abstract searchByName(
    name: string,
    limit: number,
    offset: number,
  ): Promise<PublicProfile[]>;
}
