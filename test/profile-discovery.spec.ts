import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { ProfileDiscoveryRepository } from '../src/application/repositories/profile-discovery-repository.js';
import { ProfileRepository } from '../src/application/repositories/profile-repository.js';
import { ImageStorage } from '../src/application/storage/image-storage.js';
import { AppModule } from '../src/infra/app-module.js';
import { JwtAccessTokens } from '../src/infra/cryptography/jwt-access-tokens.js';

it('searches public profiles by name and looks up a normalized exact username', async () => {
  const ana = {
    userId: 'b875d27c-1528-4ced-9287-b9aaa0e41a53',
    username: 'ana_silva',
    displayName: 'Ana Silva',
    bio: 'Fotografia',
    avatarUrl: null,
  };
  const repository: ProfileDiscoveryRepository = {
    findByUsername: vi.fn(async (username) =>
      username === ana.username ? { ...ana, avatarKey: 'avatar.png' } : null,
    ),
    searchByName: vi.fn(async (name, _limit, offset) =>
      offset === 0 && ana.displayName.toLowerCase().includes(name.toLowerCase())
        ? [ana]
        : [],
    ),
  };
  const avatarUrl = 'https://example.com/signed-avatar';
  const signAvatar = vi.fn(async () => avatarUrl);
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ProfileDiscoveryRepository)
    .useValue(repository)
    .overrideProvider(ImageStorage)
    .useValue({ url: signAvatar })
    .overrideProvider(JwtAccessTokens)
    .useValue({
      verify: (token: string) => (token === 'valid' ? ana.userId : null),
    })
    .compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.listen(0, '127.0.0.1');
    const base = await app.getUrl();
    const query = (params: string, authorized = true) =>
      fetch(base + '/profiles' + params, {
        headers: authorized ? { authorization: 'Bearer valid' } : undefined,
      });
    expect((await query('?search=ana', false)).status).toBe(401);
    for (const params of [
      '',
      '?search=%20',
      '?search=ana&username=ana_silva',
      '?search=a&search=b',
      '?username=%40ana',
      '?search=ana&limit=101',
    ]) {
      expect((await query(params)).status).toBe(400);
    }
    const partial = await query('?search=%20sILv%20');
    expect(partial.status).toBe(200);
    expect(await partial.json()).toEqual([ana]);
    expect(repository.searchByName).toHaveBeenCalledWith('sILv', 20, 0);

    const exact = await query('?username=%20ANA_SILVA%20');
    expect(exact.status).toBe(200);
    expect(await exact.json()).toEqual([{ ...ana, avatarUrl }]);
    expect(signAvatar).toHaveBeenCalledWith('avatar.png');
    expect(repository.findByUsername).toHaveBeenCalledWith('ana_silva');

    expect(await (await query('?username=ana')).json()).toEqual([]);
    expect(await (await query('?search=unknown')).json()).toEqual([]);
    expect(await (await query('?search=ana&limit=1&offset=1')).json()).toEqual(
      [],
    );
    expect(repository.searchByName).toHaveBeenCalledWith('ana', 1, 1);
  } finally {
    await app.close();
  }
});

it('returns only public profile data for another user by ID', async () => {
  const requesterId = 'b875d27c-1528-4ced-9287-b9aaa0e41a53';
  const userId = '75520ee0-376d-4172-9750-b7eeaf29b5ff';
  const publicProfile = {
    userId,
    username: 'ana_silva',
    displayName: 'Ana Silva',
    bio: null,
    avatarUrl: null,
  };
  const findByUserId = vi.fn(async (id: string) =>
    id === userId
      ? { ...publicProfile, id: 'internal-profile-id', avatarKey: 'avatar.png' }
      : null,
  );
  const avatarUrl = 'https://example.com/signed-avatar';
  const signAvatar = vi.fn(async () => avatarUrl);
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ProfileRepository)
    .useValue({ findByUserId })
    .overrideProvider(ImageStorage)
    .useValue({ url: signAvatar })
    .overrideProvider(JwtAccessTokens)
    .useValue({
      verify: (token: string) => (token === 'valid' ? requesterId : null),
    })
    .compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.listen(0, '127.0.0.1');
    const base = await app.getUrl();
    const get = (id: string, authorized = true) =>
      fetch(`${base}/user-info/${id}`, {
        headers: authorized ? { authorization: 'Bearer valid' } : undefined,
      });

    expect((await get(userId, false)).status).toBe(401);
    expect((await get('invalid')).status).toBe(400);
    expect(findByUserId).not.toHaveBeenCalled();
    expect((await get(requesterId)).status).toBe(404);

    const response = await get(userId);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ...publicProfile, avatarUrl });
    expect(findByUserId).toHaveBeenLastCalledWith(userId);
    expect(signAvatar).toHaveBeenCalledWith('avatar.png');
  } finally {
    await app.close();
  }
});
