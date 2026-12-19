import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type {
  PostPage,
  PostRepository,
} from '../../application/repositories/post-repository.js';
import type { ProfileAvatarRepository } from '../../application/repositories/profile-avatar-repository.js';
import type { PostSnapshot } from '../../enterprise/entities/post.js';
import type { Contract } from './contract.d.js';
import contractJson from './contract.json' with { type: 'json' };

@Injectable()
export class PostgresSocialRepository
  implements PostRepository, ProfileAvatarRepository, OnModuleDestroy
{
  private readonly db = postgres({
    contract: contractFromJson<Contract>(contractJson),
    url: process.env.DATABASE_URL,
  });

  async onModuleDestroy() {
    await this.db.close();
  }

  async create(post: PostSnapshot) {
    await this.db.orm.public.Post.create(post);
  }

  async findById(id: string) {
    return (await this.db.orm.public.Post.where({ id }).first()) ?? null;
  }

  async list(userId?: string, page?: PostPage) {
    const ordered = this.db.orm.public.Post.where(
      userId === undefined ? {} : { userId },
    ).orderBy([(post) => post.createdAt.desc(), (post) => post.id.desc()]);
    return await (
      page ? ordered.offset(page.offset).limit(page.limit) : ordered
    ).all();
  }

  async updateDescription(
    id: string,
    userId: string,
    description: string | null,
  ) {
    const result = await this.db.execute(
      this.db.raw.sql`
        UPDATE public.posts SET description = ${JSON.stringify(description)}::jsonb #>> '{}'
        WHERE id = ${id}::uuid AND user_id = ${userId}::uuid
      `
        .affectedCount()
        .build(),
    );
    return result.affectedRows === 1;
  }

  async delete(id: string, userId: string) {
    const result = await this.db.execute(
      this.db.raw.sql`
        DELETE FROM public.posts WHERE id = ${id}::uuid AND user_id = ${userId}::uuid
      `
        .affectedCount()
        .build(),
    );
    return result.affectedRows === 1;
  }

  async replaceAvatar(userId: string, key: string) {
    return this.db.transaction(async (tx) => {
      const profiles = await tx.query(
        tx.raw.sql`
          SELECT jsonb_build_object('previousKey', avatar_key) AS replacement
          FROM public.profiles WHERE user_id = ${userId}::uuid FOR UPDATE
        `
          .returnsRow({ replacement: 'pg/jsonb@1' })
          .build(),
      );
      const [profile] = profiles;
      if (!profile) return null;
      await tx.execute(
        tx.raw.sql`
          UPDATE public.profiles SET avatar_key = ${key},
            updated_at = greatest(clock_timestamp(), updated_at + interval '1 millisecond')
          WHERE user_id = ${userId}::uuid
        `
          .affectedCount()
          .build(),
      );
      return profile.replacement as { previousKey: string | null };
    });
  }
}
