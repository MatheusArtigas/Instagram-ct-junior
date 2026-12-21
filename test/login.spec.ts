import 'reflect-metadata';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtemp, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { LoginRepository } from '../src/application/repositories/login-repository.js';
import { PostRepository } from '../src/application/repositories/post-repository.js';
import { ImageStorage } from '../src/application/storage/image-storage.js';
import { AppModule } from '../src/infra/app-module.js';
import { Argon2PasswordHasher } from '../src/infra/cryptography/argon2-password-hasher.js';
import { JwtAccessTokens } from '../src/infra/cryptography/jwt-access-tokens.js';

it('authenticates over HTTP and protects the feed with the RS256 token', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ct-jwt-'));
  const privatePath = join(directory, 'secret.private');
  const publicPath = join(directory, 'secret.public');
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  await Promise.all([
    writeFile(privatePath, privateKey, { mode: 0o600 }),
    writeFile(publicPath, publicKey),
  ]);
  vi.stubEnv('JWT_PRIVATE_KEY_PATH', privatePath);
  vi.stubEnv('JWT_PUBLIC_KEY_PATH', publicPath);

  const userId = 'e709e2dd-cc35-48c9-9517-85cdca19b687';
  // Previously registered passwords without a special character still work.
  const password = ' senha antiga 123 ';
  const passwordHash = await new Argon2PasswordHasher().hash(password);
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ImageStorage)
    .useValue({})
    .overrideProvider(PostRepository)
    .useValue({ list: async () => [] })
    .overrideProvider(LoginRepository)
    .useValue({
      findCredentialsByEmail: async (email: string) =>
        email === 'person@example.com' ? { id: userId, passwordHash } : null,
    })
    .compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.listen(0, '127.0.0.1');
    const url = (await app.getUrl()) + '/login';
    const feed = (authorization?: string) =>
      fetch(new URL('/posts', url), {
        headers: authorization ? { authorization } : undefined,
      });
    const post = (body: unknown) =>
      fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });

    const before = Math.floor(Date.now() / 1000);
    const response = await post({ email: ' PERSON@Example.com ', password });
    const after = Math.floor(Date.now() / 1000);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const json = await response.json();
    expect(json).toEqual({ accessToken: expect.any(String) });
    const token: string = json.accessToken;
    const [header, payload, signature] = token.split('.');
    expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toEqual({
      alg: 'RS256',
      typ: 'JWT',
    });
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
    expect(claims).toEqual({ sub: userId, exp: expect.any(Number) });
    expect(claims.exp).toBeGreaterThanOrEqual(before + 7200);
    expect(claims.exp).toBeLessThanOrEqual(after + 7200);

    // A fresh verifier can validate the JWT with only the public key.
    vi.stubEnv('JWT_PRIVATE_KEY_PATH', undefined);
    const validator = new JwtAccessTokens();
    expect(validator.verify(token)).toBe(userId);
    const alteredSignature =
      (signature.startsWith('A') ? 'B' : 'A') + signature.slice(1);
    const alteredToken = `${header}.${payload}.${alteredSignature}`;
    expect(validator.verify(alteredToken)).toBeNull();
    const authorized = await feed(`Bearer ${token}`);
    expect(authorized.status).toBe(200);
    expect(await authorized.json()).toEqual([]);
    expect(
      (
        await fetch(new URL('/me', url), {
          headers: { authorization: `Bearer ${token}` },
        })
      ).status,
    ).toBe(404);
    for (const authorization of [
      undefined,
      `Basic ${token}`,
      'Bearer invalid',
      `Bearer ${alteredToken}`,
    ]) {
      const rejected = await feed(authorization);
      expect(rejected.status).toBe(401);
      expect(rejected.headers.get('www-authenticate')).toBe('Bearer');
    }
    const noneHeader = Buffer.from('{"alg":"none","typ":"JWT"}').toString(
      'base64url',
    );
    expect(validator.verify(`${noneHeader}.${payload}.`)).toBeNull();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(claims.exp * 1000);
    try {
      expect(validator.verify(token)).toBeNull();
      expect((await feed(`Bearer ${token}`)).status).toBe(401);
    } finally {
      clock.mockRestore();
    }

    for (const input of [
      { email: 'person@example.com', password: password.trim() },
      { email: 'unknown@example.com', password },
      {},
    ]) {
      const rejected = await post(input);
      expect(rejected.status).toBe(401);
      expect(await rejected.json()).toMatchObject({
        message: 'Invalid email or password',
      });
    }
  } finally {
    await app.close();
    vi.unstubAllEnvs();
    await Promise.all([unlink(privatePath), unlink(publicPath)]);
    await rmdir(directory);
  }
});
