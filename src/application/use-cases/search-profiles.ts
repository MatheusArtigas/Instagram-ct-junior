import { Inject, Injectable } from '@nestjs/common';
import { type Either, left, right } from '../../core/either.js';
import {
  ProfileDiscoveryRepository,
  type PublicProfile,
} from '../repositories/profile-discovery-repository.js';

@Injectable()
export class SearchProfiles {
  constructor(
    @Inject(ProfileDiscoveryRepository)
    private readonly profiles: ProfileDiscoveryRepository,
  ) {}

  async execute(
    search: unknown,
    username: unknown,
    limit: number,
    offset: number,
  ): Promise<Either<Error, PublicProfile[]>> {
    if ((search === undefined) === (username === undefined)) {
      return left(new Error('Provide either search or username'));
    }

    if (username !== undefined) {
      const normalized =
        typeof username === 'string' ? username.trim().toLowerCase() : '';
      if (!/^[a-z0-9_]{3,30}$/.test(normalized)) {
        return left(
          new Error(
            'Username must contain 3 to 30 letters, digits or underscores',
          ),
        );
      }
      const profile = await this.profiles.findByUsername(normalized);
      return right(profile && offset === 0 ? [profile] : []);
    }

    const term = typeof search === 'string' ? search.trim() : '';
    if (
      term.length === 0 ||
      Array.from(term).length > 80 ||
      /[\0\uD800-\uDFFF]/u.test(term)
    ) {
      return left(new Error('Search must contain 1 to 80 valid characters'));
    }
    return right(await this.profiles.searchByName(term, limit, offset));
  }
}
