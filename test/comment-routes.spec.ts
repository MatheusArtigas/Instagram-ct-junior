import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { CommentRepository } from '../src/application/repositories/comment-repository.js';
import { ImageStorage } from '../src/application/storage/image-storage.js';
import type { CommentSnapshot } from '../src/enterprise/entities/comment.js';
import { AppModule } from '../src/infra/app-module.js';
import { JwtAccessTokens } from '../src/infra/cryptography/jwt-access-tokens.js';

it('allows a signed-in user to comment on another user’s post and only the comment author to delete it', async () => {
  const postId = randomUUID();
  const otherPostId = randomUUID();
  const postAuthor = randomUUID();
  const commentAuthor = randomUUID();
  const comments = new Map<string, CommentSnapshot>();
  const repository: CommentRepository = {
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
