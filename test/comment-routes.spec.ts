import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { CommentRepository } from '../src/application/repositories/comment-repository.js';
import { ImageStorage } from '../src/application/storage/image-storage.js';
import type { CommentSnapshot } from '../src/enterprise/entities/comment.js';
import { AppModule } from '../src/infra/app-module.js';
import { JwtAccessTokens } from '../src/infra/cryptography/jwt-access-tokens.js';

it('creates, lists and deletes comments with authorization and pagination', async () => {
  const postId = randomUUID();
  const otherPostId = randomUUID();
  const emptyPostId = randomUUID();
  const postAuthor = randomUUID();
  const commentAuthor = randomUUID();
  const comments = new Map<string, CommentSnapshot>();
  const listComments = vi.fn(
    async (targetPost: string, limit: number, offset: number) => {
      if (targetPost === emptyPostId) return [];
      if (targetPost !== postId) return null;
      return [...comments.values()]
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id),
        )
        .slice(offset, offset + limit);
    },
  );
  const repository: CommentRepository = {
    listComments,
    async createComment(comment) {
      if (comment.postId !== postId) return false;
      comments.set(comment.id, comment);
      return true;
    },
    async findCommentAuthor(targetPost, id) {
      const comment = comments.get(id);
      return comment?.postId === targetPost ? comment.userId : null;
    },
    async deleteComment(targetPost, id, userId) {
      const comment = comments.get(id);
      return comment?.postId === targetPost && comment.userId === userId
        ? comments.delete(id)
        : false;
    },
  };
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ImageStorage)
    .useValue({})
    .overrideProvider(CommentRepository)
    .useValue(repository)
    .overrideProvider(JwtAccessTokens)
    .useValue({
      verify(token: string) {
        return (
          new Map([
            ['post-author', postAuthor],
            ['comment-author', commentAuthor],
          ]).get(token) ?? null
        );
      },
    })
    .compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.listen(0, '127.0.0.1');
    const origin = await app.getUrl();
    const request = (path: string, token?: string, body?: object) =>
      fetch(origin + path, {
        method: body ? 'POST' : 'DELETE',
        headers: {
          ...(token && { authorization: `Bearer ${token}` }),
          ...(body && { 'content-type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
      });
    const path = `/post/${postId}/comments`;
    const list = (target: string, token?: string) =>
      fetch(origin + target, {
        headers: token ? { authorization: `Bearer ${token}` } : undefined,
      });
    expect((await request(path, undefined, { text: 'Olá' })).status).toBe(401);
    expect(
      (
        await request('/post/invalid/comments', 'comment-author', {
          text: 'Oi',
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(`/post/${otherPostId}/comments`, 'comment-author', {
          text: 'Oi',
        })
      ).status,
    ).toBe(404);

    for (const body of [
      {},
      { text: null },
      { text: '  ' },
      { text: 'a\0b' },
      { text: '🙂'.repeat(501) },
    ]) {
      expect((await request(path, 'comment-author', body)).status).toBe(400);
    }
    const text = '🙂'.repeat(500);
    const created = await request(path, 'comment-author', {
      text: ` ${text} `,
      userId: postAuthor,
    });
    expect(created.status).toBe(201);
    const comment = await created.json();
    expect(comment).toEqual({
      id: expect.any(String),
      postId,
      userId: commentAuthor,
      text,
      createdAt: expect.any(String),
    });

    const olderComment = {
      ...comment,
      id: randomUUID(),
      text: 'Mais antigo',
      createdAt: new Date(Date.parse(comment.createdAt) - 1000),
    };
    comments.set(olderComment.id, olderComment);

    expect((await list(path)).status).toBe(401);
    expect((await list('/post/invalid/comments', 'post-author')).status).toBe(
      400,
    );
    expect(
      (await list(`/post/${otherPostId}/comments`, 'post-author')).status,
    ).toBe(404);
    const empty = await list(`/post/${emptyPostId}/comments`, 'post-author');
    expect(empty.status).toBe(200);
    expect(await empty.json()).toEqual([]);
    for (const params of [
      'limit=0',
      'limit=101',
      'offset=-1',
      'limit=1&limit=2',
    ]) {
      expect((await list(`${path}?${params}`, 'post-author')).status).toBe(400);
    }
    const first = await list(path, 'post-author');
    expect(first.status).toBe(200);
    expect((await first.json()).map(({ id }: { id: string }) => id)).toEqual([
      comment.id,
      olderComment.id,
    ]);
    expect(listComments).toHaveBeenLastCalledWith(postId, 20, 0);
    const page = await list(`${path}?limit=1&offset=1`, 'post-author');
    expect(page.status).toBe(200);
    expect(await page.json()).toEqual([
      { ...olderComment, createdAt: olderComment.createdAt.toISOString() },
    ]);
    expect(listComments).toHaveBeenLastCalledWith(postId, 1, 1);
    const pastEnd = await list(`${path}?offset=2`, 'post-author');
    expect(pastEnd.status).toBe(200);
    expect(await pastEnd.json()).toEqual([]);
    expect(listComments).toHaveBeenLastCalledWith(postId, 20, 2);

    const target = `${path}/${comment.id}`;
    expect((await request(target)).status).toBe(401);
    expect((await request(`${path}/invalid`, 'comment-author')).status).toBe(
      400,
    );
    expect((await request(target, 'post-author')).status).toBe(403);
    expect(
      (
        await request(
          `/post/${otherPostId}/comments/${comment.id}`,
          'comment-author',
        )
      ).status,
    ).toBe(404);
    const deleted = await request(target, 'comment-author');
    expect(deleted.status).toBe(204);
    expect(await deleted.text()).toBe('');
    expect((await request(target, 'comment-author')).status).toBe(404);
  } finally {
    await app.close();
  }
});
