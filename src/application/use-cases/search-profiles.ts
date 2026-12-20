import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { type Either, left, right } from '../../core/either.js';
import {
  ProfileDiscoveryRepository,
  type PublicProfile,
} from '../repositories/profile-discovery-repository.js';

const usernameMessage =
  'Username must contain 3 to 30 letters, digits or underscores';
const searchMessage = 'Search must contain 1 to 80 valid characters';

const usernameSchema = z
  .string({ error: usernameMessage })
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,30}$/, usernameMessage);
const searchSchema = z
  .string({ error: searchMessage })
  .trim()
  .refine(
    (term) =>
      term.length > 0 &&
      Array.from(term).length <= 80 &&
      !/[\0\uD800-\uDFFF]/u.test(term),
    searchMessage,
  );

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
      const parsed = usernameSchema.safeParse(username);
      if (!parsed.success) return left(new Error(usernameMessage));
      const profile = await this.profiles.findByUsername(parsed.data);
      return right(profile && offset === 0 ? [profile] : []);
    }

    const parsed = searchSchema.safeParse(search);
    if (!parsed.success) return left(new Error(searchMessage));
    return right(await this.profiles.searchByName(parsed.data, limit, offset));
  }
}
