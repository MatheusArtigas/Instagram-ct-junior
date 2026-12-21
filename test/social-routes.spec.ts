import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { PostRepository } from '../src/application/repositories/post-repository.js';
import { ProfileAvatarRepository } from '../src/application/repositories/profile-avatar-repository.js';
import {
  ImageStorage,
  ImageStorageUnavailableError,
  maxImageBytes,
} from '../src/application/storage/image-storage.js';
import { ImageUploadRepository } from '../src/application/storage/image-upload-repository.js';
import type { PostSnapshot } from '../src/enterprise/entities/post.js';
import { AppModule } from '../src/infra/app-module.js';
import { JwtAccessTokens } from '../src/infra/cryptography/jwt-access-tokens.js';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAC0lEQVR4nGNgQAYAAA4AAamRc7EAAAAASUVORK5CYII=',
  'base64',
);
const jpeg = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAACAAIBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AP7//2Q==',
  'base64',
);
const webp = Buffer.from(
  'UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoCAAIAAUAmJaQAA3AA/v02aAA=',
  'base64',
);

it('creates, lists, edits and deletes posts, and replaces only the authenticated profile avatar', async () => {
  const owner = randomUUID();
  const other = randomUUID();
  const posts = new Map<string, PostSnapshot>();
  const images = new Map<string, Uint8Array>([['old.png', png]]);
  const cleanupKeys: string[] = [];
  const reserved = new Set<string>();
  let loseWriteResponse = false;
  let loseUploadResponse = false;
  const avatars = new Map<string, string>([
    [owner, 'old.png'],
    [other, 'other.png'],
  ]);
  const postsRepository: PostRepository = {
    async create(post) {
      expect(reserved.delete(post.imageKey)).toBe(true);
      posts.set(post.id, post);
      if (loseWriteResponse) throw new Error('Lost database response');
    },
    async findById(id) {
      return posts.get(id) ?? null;
    },
    async list(userId, page) {
      const sorted = Array.from(posts.values())
        .filter((post) => userId === undefined || userId === post.userId)
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id),
        );
      return page
        ? sorted.slice(page.offset, page.offset + page.limit)
        : sorted;
    },
    async updateDescription(id, userId, description) {
      const post = posts.get(id);
      if (post?.userId !== userId) return false;
      post.description = description;
      return true;
    },
    async delete(id, userId) {
      const post = posts.get(id);
      if (post?.userId !== userId) return false;
      posts.delete(id);
      cleanupKeys.push(post.imageKey);
      return true;
    },
  };
  const profilesRepository: ProfileAvatarRepository = {
    async replaceAvatar(userId, key) {
      const previousKey = avatars.get(userId);
      if (previousKey === undefined) return false;
      expect(reserved.delete(key)).toBe(true);
      avatars.set(userId, key);
      cleanupKeys.push(previousKey);
      if (loseWriteResponse) throw new Error('Lost database response');
      return true;
    },
  };
  const storage: ImageStorage = {
    async put(key, bytes) {
      expect(reserved.has(key)).toBe(true);
      images.set(key, bytes);
      if (loseUploadResponse) throw new ImageStorageUnavailableError();
    },
    async remove(key) {
      images.delete(key);
    },
    async url(key) {
      return 'https://images.example/' + key;
    },
    async listUploadKeys() {
      return { keys: [] };
    },
  };

  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PostRepository)
    .useValue(postsRepository)
    .overrideProvider(ProfileAvatarRepository)
    .useValue(profilesRepository)
    .overrideProvider(ImageStorage)
    .useValue(storage)
    .overrideProvider(ImageUploadRepository)
    .useValue({
      async reserveUpload(key: string) {
        reserved.add(key);
      },
    })
    .overrideProvider(JwtAccessTokens)
    .useValue({
      verify: (token: string) =>
        ({ owner, other })[token as 'owner' | 'other'] ?? null,
    })
    .compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.listen(0, '127.0.0.1');
    const baseUrl = await app.getUrl();
    const request = (
      method: string,
      path: string,
      token?: string,
      body?: FormData | object,
    ) => {
      const headers = new Headers();
      if (token) headers.set('Authorization', 'Bearer ' + token);
      const form = body instanceof FormData;
      if (body && !form) headers.set('Content-Type', 'application/json');
      return fetch(baseUrl + path, {
        method,
        headers,
        body: form ? body : body && JSON.stringify(body),
      });
    };
    const upload = (bytes: Uint8Array, description?: string) => {
      const form = new FormData();
      form.set(
        'image',
        new Blob([Uint8Array.from(bytes)], { type: 'image/png' }),
        'untrusted-name.png',
      );
      if (description !== undefined) form.set('description', description);
      return form;
    };
    for (const [method, path] of [
      ['GET', '/posts'],
      ['GET', '/my-posts'],
      ['POST', '/post'],
      ['PATCH', '/user'],
      ['PATCH', '/post/' + owner],
      ['DELETE', '/post/' + owner],
    ]) {
      expect((await request(method, path)).status).toBe(401);
    }
    expect((await request('GET', '/posts', 'invalid')).status).toBe(401);
    expect(
      (await request('POST', '/post', 'owner', new FormData())).status,
    ).toBe(400);
    expect(
      (await request('POST', '/post', 'owner', upload(Buffer.from('fake PNG'))))
        .status,
    ).toBe(400);
    expect(
      (
        await request(
          'PATCH',
          '/user',
          'owner',
          upload(Buffer.alloc(maxImageBytes + 10)),
        )
      ).status,
    ).toBe(413);
    for (const invalid of [
      png.subarray(0, 33),
      Buffer.from([0xff, 0xd8, 0xff, 0xff, 0xd9]),
      Buffer.from('RIFF\x0c\x00\x00\x00WEBPVP8 \x00\x00\x00\x00', 'latin1'),
    ]) {
      expect(
        (await request('POST', '/post', 'owner', upload(invalid))).status,
      ).toBe(400);
    }
    expect(images.size).toBe(1);

    const create = await request(
      'POST',
      '/post',
      'owner',
      upload(png, 'First'),
    );
    expect(create.status).toBe(201);
    const first = await create.json();
    expect(first).toMatchObject({
      userId: owner,
      description: 'First',
      imageUrl: expect.stringMatching(/^https:\/\/images\.example\//),
    });
    expect(first).not.toHaveProperty('imageKey');
    const firstRecord = posts.get(first.id)!;
    firstRecord.createdAt = new Date(0);
    const createOther = await request('POST', '/post', 'other', upload(png));
    expect(createOther.status).toBe(201);
    const second = await createOther.json();
    expect(second.description).toBeNull();
    const feed = await request('GET', '/posts', 'owner');
    expect(feed.status).toBe(200);
    expect((await feed.json()).map((post: PostSnapshot) => post.id)).toEqual([
      second.id,
      first.id,
    ]);
    const authorFeed = await request(
      'GET',
      '/posts?authorId=' + other,
      'owner',
    );
    expect(authorFeed.status).toBe(200);
    expect(
      (await authorFeed.json()).map((post: PostSnapshot) => post.id),
    ).toEqual([second.id]);
    const authorPage = await request(
      'GET',
      '/posts?authorId=' + other + '&limit=1&offset=1',
      'owner',
    );
    expect(await authorPage.json()).toEqual([]);
    expect(
      (await request('GET', '/posts?authorId=invalid', 'owner')).status,
    ).toBe(400);
    expect((await request('GET', '/posts?authorId=' + other)).status).toBe(401);
    const ownWithAuthor = await request(
      'GET',
      '/my-posts?authorId=' + other,
      'owner',
    );
    expect(
      (await ownWithAuthor.json()).map((post: PostSnapshot) => post.id),
    ).toEqual([first.id]);
    const ownFeed = await request('GET', '/my-posts', 'owner');
    expect(ownFeed.status).toBe(200);
    expect((await ownFeed.json()).map((post: PostSnapshot) => post.id)).toEqual(
      [first.id],
    );
    const page = await request('GET', '/posts?limit=1&offset=1', 'owner');
    expect((await page.json()).map((post: PostSnapshot) => post.id)).toEqual([
      first.id,
    ]);
    const ownPage = await request('GET', '/my-posts?limit=1&offset=1', 'owner');
    expect(await ownPage.json()).toEqual([]);
    for (const query of [
      'limit=101',
      'limit=',
      'limit=1&limit=2',
      'limit=1e1',
      'offset=-1',
      'offset=2147483648',
    ]) {
      expect((await request('GET', '/posts?' + query, 'owner')).status).toBe(
        400,
      );
    }

    const postPath = '/post/' + first.id;
    expect(
      (await request('PATCH', postPath, 'other', { description: 'No' })).status,
    ).toBe(403);
    expect((await request('DELETE', postPath, 'other')).status).toBe(403);
    expect(cleanupKeys).toEqual([]);
    expect((await request('PATCH', postPath, 'owner', {})).status).toBe(400);
    expect(
      (await request('PATCH', postPath, 'other', { description: 1 })).status,
    ).toBe(403);
    expect(
      (await request('PATCH', postPath, 'owner', { description: 1 })).status,
    ).toBe(400);
    const edited = await request('PATCH', postPath, 'owner', {
      description: null,
    });
    expect(edited.status).toBe(204);
    expect(await edited.text()).toBe('');
    expect(firstRecord.description).toBeNull();
    const deleted = await request('DELETE', postPath, 'owner');
    expect(deleted.status).toBe(200);
    expect(await deleted.text()).toBe('');
    expect(posts.has(first.id)).toBe(false);
    expect(images.has(firstRecord.imageKey)).toBe(true);
    expect(cleanupKeys).toEqual([firstRecord.imageKey]);
    expect((await request('DELETE', postPath, 'owner')).status).toBe(404);
    expect(
      (await request('PATCH', postPath, 'owner', { description: 'Missing' }))
        .status,
    ).toBe(404);

    const updated = await request('PATCH', '/user', 'owner', upload(jpeg));
    expect(updated.status).toBe(204);
    expect(images.has('old.png')).toBe(true);
    expect(cleanupKeys).toEqual([firstRecord.imageKey, 'old.png']);
    expect(images.has(avatars.get(owner)!)).toBe(true);
    expect(avatars.get(other)).toBe('other.png');
    const previousAvatar = avatars.get(owner)!;
    expect(
      (await request('PATCH', '/user', 'owner', upload(webp))).status,
    ).toBe(204);
    expect(images.has(previousAvatar)).toBe(true);
    expect(avatars.get(owner)).toMatch(/\.webp$/);
    expect(cleanupKeys).toEqual([
      firstRecord.imageKey,
      'old.png',
      previousAvatar,
    ]);

    loseWriteResponse = true;
    const lostPost = await request(
      'POST',
      '/post',
      'owner',
      upload(png, 'Committed'),
    );
    expect(lostPost.status).toBe(500);
    const committed = [...posts.values()].find(
      (post) => post.description === 'Committed',
    )!;
    expect(images.has(committed.imageKey)).toBe(true);
    expect(reserved.has(committed.imageKey)).toBe(false);
    const lostAvatar = await request('PATCH', '/user', 'owner', upload(jpeg));
    expect(lostAvatar.status).toBe(500);
    expect(images.has(avatars.get(owner)!)).toBe(true);
    expect(reserved.has(avatars.get(owner)!)).toBe(false);

    loseWriteResponse = false;
    loseUploadResponse = true;
    const failedUpload = await request(
      'POST',
      '/post',
      'owner',
      upload(png, 'Abandoned'),
    );
    expect(failedUpload.status).toBe(503);
    expect(
      [...posts.values()].some((post) => post.description === 'Abandoned'),
    ).toBe(false);
    expect(reserved.size).toBe(1);
    expect(images.has([...reserved][0])).toBe(true);
  } finally {
    await app.close();
  }
});
