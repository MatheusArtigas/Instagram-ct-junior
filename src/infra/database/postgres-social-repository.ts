import { Injectable, type BeforeApplicationShutdown } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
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
import { ImageStorageUnavailableError } from '../../application/storage/image-storage.js';
import type { ImageUploadRepository } from '../../application/storage/image-upload-repository.js';
import type { PostSnapshot } from '../../enterprise/entities/post.js';
import type { Contract } from './contract.d.js';
import contractJson from './contract.json' with { type: 'json' };
import type {
  ImageCleanupJob,
  ImageCleanupQueue,
} from './image-cleanup-queue.js';

@Injectable()
export class PostgresSocialRepository
  implements
    PostRepository,
    CommentRepository,
    ProfileAvatarRepository,
    ProfileDiscoveryRepository,
    ProfileRepository,
    ImageCleanupQueue,
    ImageUploadRepository,
    BeforeApplicationShutdown
{
  private readonly db = postgres({
    contract: contractFromJson<Contract>(contractJson),
    url: process.env.DATABASE_URL,
  });

  async beforeApplicationShutdown() {
    await this.db.close();
  }

  async create(post: PostSnapshot) {
    await this.db.transaction(async (tx) => {
      const reservation = await tx.execute(this.consumeUpload(post.imageKey));
      if (reservation.affectedRows !== 1)
        throw new ImageStorageUnavailableError();
      await tx.orm.public.Post.create(post);
    });
  }

  async reserveUpload(key: string): Promise<void> {
    await this.db.execute(
      this.db.raw.sql`
        INSERT INTO public.image_cleanup_jobs (object_key, upload_state, available_at)
        VALUES (${key}, 'pending', statement_timestamp() + interval '15 minutes')
      `
        .affectedCount()
        .build(),
    );
  }

  private consumeUpload(key: string) {
    return this.db.raw.sql`
      DELETE FROM public.image_cleanup_jobs
      WHERE object_key = ${key} AND upload_state = 'pending' AND available_at > clock_timestamp()
        AND attempts = 0 AND lease_token IS NULL
    `
      .affectedCount()
      .build();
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
        WITH deleted AS (
          DELETE FROM public.posts
          WHERE id = ${id}::uuid AND user_id = ${userId}::uuid
          RETURNING image_key
        )
        INSERT INTO public.image_cleanup_jobs (object_key)
        SELECT image_key FROM deleted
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
      if (!profile) return false;
      const reservation = await tx.execute(this.consumeUpload(key));
      if (reservation.affectedRows !== 1)
        throw new ImageStorageUnavailableError();
      await tx.execute(
        tx.raw.sql`
          UPDATE public.profiles SET avatar_key = ${key},
            updated_at = greatest(clock_timestamp(), updated_at + interval '1 millisecond')
          WHERE user_id = ${userId}::uuid
        `
          .affectedCount()
          .build(),
      );
      const { previousKey } = profile.replacement as {
        previousKey: string | null;
      };
      if (previousKey && previousKey !== key) {
        await tx.orm.public.ImageCleanupJob.create({ objectKey: previousKey });
      }
      return true;
    });
  }

  async claim(leaseSeconds: number): Promise<ImageCleanupJob | null> {
    const leaseToken = randomUUID();
    const [job] = await this.db.query(
      this.db.raw.sql`
        WITH pending AS (
          SELECT object_key FROM public.image_cleanup_jobs
          WHERE available_at <= statement_timestamp()
          ORDER BY available_at, object_key
          LIMIT 1 FOR UPDATE SKIP LOCKED
        )
        UPDATE public.image_cleanup_jobs AS job
        SET available_at = statement_timestamp() + make_interval(secs => ${leaseSeconds}::integer),
            lease_token = ${leaseToken}::uuid,
            upload_state = CASE WHEN job.upload_state = 'pending' THEN 'abandoned' ELSE job.upload_state END,
            attempts = job.attempts + 1
        FROM pending
        WHERE job.object_key = pending.object_key
        RETURNING job.object_key AS "objectKey", job.attempts
      `
        .returnsRow({ objectKey: 'pg/text@1', attempts: 'pg/int4@1' })
        .build(),
    );
    return job ? { ...job, leaseToken } : null;
  }

  async complete({ objectKey, leaseToken }: ImageCleanupJob): Promise<void> {
    await this.db.execute(
      this.db.raw.sql`
        WITH cleaned_upload AS (
          UPDATE public.image_cleanup_jobs
          SET upload_state = 'cleaned', available_at = NULL, lease_token = NULL
          WHERE object_key = ${objectKey} AND lease_token = ${leaseToken}::uuid
            AND upload_state = 'abandoned'
        )
        DELETE FROM public.image_cleanup_jobs
        WHERE object_key = ${objectKey} AND lease_token = ${leaseToken}::uuid
          AND upload_state IS NULL
      `
        .affectedCount()
        .build(),
    );
  }

  async retry(
    { objectKey, leaseToken }: ImageCleanupJob,
    delaySeconds: number,
  ): Promise<void> {
    await this.db.execute(
      this.db.raw.sql`
        UPDATE public.image_cleanup_jobs
        SET available_at = statement_timestamp() + make_interval(secs => ${delaySeconds}::integer),
            lease_token = NULL
        WHERE object_key = ${objectKey} AND lease_token = ${leaseToken}::uuid
      `
        .affectedCount()
        .build(),
    );
  }

  async requeueAbandonedUploads(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    // Only uploads abandoned by this database may be scheduled again after a late PUT.
    await this.db.execute(
      this.db.raw.sql`
        UPDATE public.image_cleanup_jobs
        SET upload_state = 'abandoned', available_at = statement_timestamp()
        WHERE upload_state = 'cleaned'
          AND object_key IN (SELECT jsonb_array_elements_text(${JSON.stringify(keys)}::jsonb))
      `
        .affectedCount()
        .build(),
    );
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
          'avatarKey',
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
