import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import {
  EmailAlreadyInUseError,
  UsernameAlreadyInUseError,
} from '../../application/errors/registration-errors.js';
import {
  RegistrationRepository,
  type RegistrationConflict,
} from '../../application/repositories/registration-repository.js';
import { type Either, left, right } from '../../core/either.js';
import type { Profile } from '../../enterprise/entities/profile.js';
import type { User } from '../../enterprise/entities/user.js';
import type { Contract } from './contract.d.js';
import contractJson from './contract.json' with { type: 'json' };

@Injectable()
export class PostgresRegistrationRepository
  extends RegistrationRepository
  implements OnModuleDestroy
{
  private readonly db = postgres({
    contract: contractFromJson<Contract>(contractJson),
    url: process.env.DATABASE_URL,
  });

  async onModuleDestroy(): Promise<void> {
    await this.db.close();
  }

  async existsByEmail(email: string): Promise<boolean> {
    const user = await this.db.orm.public.User.where({ email })
      .select('id')
      .first();
    return user != null;
  }

  async findCredentialsByEmail(email: string) {
    return (
      (await this.db.orm.public.User.where({ email })
        .select('id', 'passwordHash')
        .first()) ?? null
    );
  }

  async existsByUsername(username: string): Promise<boolean> {
    const profile = await this.db.orm.public.Profile.where({ username })
      .select('id')
      .first();
    return profile != null;
  }

  async create(
    user: User,
    profile: Profile,
  ): Promise<Either<RegistrationConflict, void>> {
    if (profile.userId !== user.id) {
      throw new Error('Profile must belong to the user being registered');
    }

    try {
      await this.db.transaction(async (tx) => {
        const userInsert = await tx.execute(
          tx.raw.sql`
            INSERT INTO public.users (id, email, password_hash, created_at, updated_at)
            VALUES (${user.id}::uuid, ${user.email}, ${user.passwordHash},
                    ${user.createdAt.toISOString()}::timestamptz,
                    ${user.updatedAt.toISOString()}::timestamptz)
            ON CONFLICT (email) DO NOTHING
          `
            .affectedCount()
            .build(),
        );
        if (userInsert.affectedRows === 0) throw new EmailAlreadyInUseError();

        const optionalFields = JSON.stringify({
          bio: profile.bio,
          avatarUrl: profile.avatarUrl,
        });
        const profileInsert = await tx.execute(
          tx.raw.sql`
            INSERT INTO public.profiles
              (id, user_id, username, display_name, bio, avatar_url, created_at, updated_at)
            SELECT ${profile.id}::uuid, ${profile.userId}::uuid,
                   ${profile.username}, ${profile.displayName},
                   fields->>'bio', fields->>'avatarUrl',
                   ${profile.createdAt.toISOString()}::timestamptz,
                   ${profile.updatedAt.toISOString()}::timestamptz
            FROM (SELECT ${optionalFields}::jsonb AS fields) AS input
            ON CONFLICT (username) DO NOTHING
          `
            .affectedCount()
            .build(),
        );
        // Throw inside the callback so a username conflict rolls back the user.
        if (profileInsert.affectedRows === 0)
          throw new UsernameAlreadyInUseError();
      });
      return right(undefined);
    } catch (error) {
      if (
        error instanceof EmailAlreadyInUseError ||
        error instanceof UsernameAlreadyInUseError
      ) {
        return left(error);
      }
      throw error;
    }
  }
}
