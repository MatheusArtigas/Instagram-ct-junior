import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { CommentRepository } from '../../application/repositories/comment-repository.js';
import type { CommentSnapshot } from '../../enterprise/entities/comment.js';
import type {
  PostPage,
  PostRepository,
} from '../../application/repositories/post-repository.js';
import type { ProfileAvatarRepository } from '../../application/repositories/profile-avatar-repository.js';
import type { ProfileDiscoveryRepository } from '../../application/repositories/profile-discovery-repository.js';
import type {
  ProfileChanges,
  ProfileRepository,
} from '../../application/repositories/profile-repository.js';
import type { PostSnapshot } from '../../enterprise/entities/post.js';
import type { Contract } from './contract.d.js';
import contractJson from './contract.json' with { type: 'json' };

@Injectable()
export class PostgresSocialRepository
  implements
    PostRepository,
    CommentRepository,
    ProfileAvatarRepository,
    ProfileDiscoveryRepository,
    ProfileRepository,
    OnModuleDestroy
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

  async createComment({
    id,
    postId,
    userId,
    text,
    createdAt,
  }: CommentSnapshot) {
    // Lock the parent until the insert finishes, including concurrent post deletion.
    const result = await this.db.execute(
      this.db.raw.sql`
        INSERT INTO public.comments (id, post_id, user_id, text, created_at)
        SELECT ${id}::uuid, post.id, ${userId}::uuid, ${text}, ${createdAt.toISOString()}::timestamptz
        FROM (
          SELECT id FROM public.posts WHERE id = ${postId}::uuid FOR KEY SHARE
        ) AS post
      `
        .affectedCount()
        .build(),
    );
    return result.affectedRows === 1;
  }

  async findCommentAuthor(postId: string, id: string) {
    const comment = await this.db.orm.public.Comment.where({ postId, id })
      .select('userId')
      .first();
    return comment?.userId ?? null;
  }

  async listComments(postId: string, limit: number, offset: number) {
    const post = await this.db.orm.public.Post.where({ id: postId })
      .select('id')
      .include('comments', (comments) =>
        comments
          .orderBy([
            (comment) => comment.createdAt.desc(),
            (comment) => comment.id.desc(),
          ])
          .offset(offset)
          .limit(limit),
      )
      .first();
    return post?.comments ?? null;
  }

  async deleteComment(postId: string, id: string, userId: string) {
    const result = await this.db.execute(
      this.db.raw.sql`
        DELETE FROM public.comments
        WHERE id = ${id}::uuid AND post_id = ${postId}::uuid AND user_id = ${userId}::uuid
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

  async findByUserId(userId: string) {
    return (
      (await this.db.orm.public.Profile.where({ userId })
        .select(
          'id',
          'userId',
          'username',
          'displayName',
          'bio',
          'avatarUrl',
          'createdAt',
          'updatedAt',
        )
        .first()) ?? null
    );
  }

  async findByUsername(username: string) {
    return (
      (await this.db.orm.public.Profile.where({ username })
        .select(
          'userId',
          'username',
          'displayName',
          'bio',
          'avatarUrl',
          'avatarKey',
        )
        .first()) ?? null
    );
  }

  async searchByName(name: string, limit: number, offset: number) {
    const escaped = name.replace(/[\\%_]/g, '\\$&');
    return await this.db.orm.public.Profile.where((profile) =>
      profile.displayName.ilike('%' + escaped + '%'),
    )
      .select(
        'userId',
        'username',
        'displayName',
        'bio',
        'avatarUrl',
        'avatarKey',
      )
      .orderBy([
        (profile) => profile.displayName.asc(),
        (profile) => profile.username.asc(),
      ])
      .offset(offset)
      .limit(limit)
      .all();
  }

  async usernameTakenByAnotherUser(username: string, userId: string) {
    const profile = await this.db.orm.public.Profile.where({ username })
      .select('userId')
      .first();
    return profile != null && profile.userId !== userId;
  }

  async update(userId: string, changes: ProfileChanges) {
    try {
      const result = await this.db.execute(
        this.db.raw.sql`
          UPDATE public.profiles AS p
          SET username = coalesce(fields->>'username', p.username),
              display_name = coalesce(fields->>'displayName', p.display_name),
              bio = CASE WHEN fields ? 'bio' THEN fields->>'bio' ELSE p.bio END,
              updated_at = CASE WHEN
                p.username IS DISTINCT FROM coalesce(fields->>'username', p.username) OR
                p.display_name IS DISTINCT FROM coalesce(fields->>'displayName', p.display_name) OR
                p.bio IS DISTINCT FROM (CASE WHEN fields ? 'bio' THEN fields->>'bio' ELSE p.bio END)
                THEN greatest(clock_timestamp(), p.updated_at + interval '1 millisecond')
                ELSE p.updated_at END
          FROM (SELECT ${JSON.stringify(changes)}::jsonb AS fields) AS input
          WHERE p.user_id = ${userId}::uuid
        `
          .affectedCount()
          .build(),
      );
      return result.affectedRows === 1
        ? ('updated' as const)
        : ('not-found' as const);
    } catch (error) {
      let detail = error;
      while (detail instanceof Error) {
        if (
          'sqlState' in detail &&
          detail.sqlState === '23505' &&
          'constraint' in detail &&
          detail.constraint === 'profiles_username_key'
        ) {
          return 'username-conflict' as const;
        }
        if (detail.cause === detail) break;
        detail = detail.cause;
      }
      throw error;
    }
  }
}
