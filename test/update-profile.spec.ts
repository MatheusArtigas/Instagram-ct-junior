import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { ProfileRepository } from '../src/application/repositories/profile-repository.js';
import { ImageStorage } from '../src/application/storage/image-storage.js';
import { Profile } from '../src/enterprise/entities/profile.js';
import { AppModule } from '../src/infra/app-module.js';
import { JwtAccessTokens } from '../src/infra/cryptography/jwt-access-tokens.js';

function createProfile(userId: string, username: string) {
  const profile = Profile.create({
    userId,
    username,
    displayName: username,
    bio: 'Old bio',
  });
  if (profile.isLeft()) throw profile.value;
  return profile.value.toJSON();
}

it('edits only the authenticated profile and returns 409 for a username taken at either check', async () => {
  const userId = randomUUID();
  const otherId = randomUUID();
  const profiles = new Map<string, ReturnType<typeof createProfile>>([
    [userId, createProfile(userId, 'owner')],
    [otherId, createProfile(otherId, 'other')],
  ]);
  let releaseChecks!: () => void;
  const bothChecked = new Promise<void>((resolve) => {
    releaseChecks = resolve;
  });
  let raceChecks = 0;
  const isTaken = (username: string, id: string) =>
    [...profiles.values()].some(
      (profile) => profile.username === username && profile.userId !== id,
    );
  const repository: ProfileRepository = {
    async findByUserId(id) {
      return profiles.get(id) ?? null;
    },
    async usernameTakenByAnotherUser(username, id) {
      const taken = isTaken(username, id);
      if (username === 'racer') {
        raceChecks++;
        if (raceChecks === 2) releaseChecks();
        await bothChecked;
      }
      return taken;
    },
    async update(id, changes) {
      const profile = profiles.get(id);
      if (!profile) return 'not-found';
      if (changes.username && isTaken(changes.username, id))
        return 'username-conflict';
      profiles.set(id, { ...profile, ...changes });
      return 'updated';
    },
  };
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ImageStorage)
    .useValue({})
    .overrideProvider(ProfileRepository)
    .useValue(repository)
    .overrideProvider(JwtAccessTokens)
    .useValue({
      verify: (token: string) =>
        ['owner', 'other', 'missing'].includes(token)
          ? { owner: userId, other: otherId, missing: randomUUID() }[token]
          : null,
    })
    .compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.listen(0, '127.0.0.1');
    const url = (await app.getUrl()) + '/user';
    const patch = (token: string, body: unknown) =>
      fetch(url, {
        method: 'PATCH',
        headers: {
          authorization: 'Bearer ' + token,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    expect((await patch('invalid', { username: 'new_name' })).status).toBe(401);
    expect((await patch('missing', { username: 'new_name' })).status).toBe(404);
    expect(
      (await patch('owner', { userId: otherId, username: 'new_name' })).status,
    ).toBe(400);
    expect((await patch('owner', { username: 'OTHER' })).status).toBe(409);
    expect(
      (await patch('owner', { username: 'new_name', displayName: '' })).status,
    ).toBe(400);
    expect((await patch('owner', { bio: '\ud800' })).status).toBe(400);
    expect((await patch('owner', {})).status).toBe(400);
    expect((await patch('owner', { bio: true })).status).toBe(400);
    expect(profiles.get(userId)?.username).toBe('owner');

    const updated = await patch('owner', {
      username: 'OWNER',
      displayName: '  Nome Público 🌎  ',
      bio: null,
    });
    expect(updated.status).toBe(204);
    expect(await updated.text()).toBe('');
    expect(profiles.get(userId)).toMatchObject({
      username: 'owner',
      displayName: 'Nome Público 🌎',
      bio: null,
    });
    expect(profiles.get(otherId)).toMatchObject({
      username: 'other',
      bio: 'Old bio',
    });

    const results = await Promise.all([
      patch('owner', { username: 'RACER' }),
      patch('other', { username: 'racer' }),
    ]);
    expect(results.map((response) => response.status).sort()).toEqual([
      204, 409,
    ]);
    expect(
      [...profiles.values()].filter((profile) => profile.username === 'racer'),
    ).toHaveLength(1);
  } finally {
    await app.close();
  }
});
