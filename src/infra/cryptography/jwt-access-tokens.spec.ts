import { generateKeyPairSync } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { JwtAccessTokens } from './jwt-access-tokens.js';

afterEach(() => {
  vi.unstubAllEnvs();
});

it('reads PEM keys from environment values, including escaped newlines', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  vi.stubEnv('JWT_PRIVATE_KEY', privateKey.replaceAll('\n', '\\n'));
  vi.stubEnv('JWT_PUBLIC_KEY', publicKey);
  vi.stubEnv('JWT_PRIVATE_KEY_PATH', '/does/not/exist');
  vi.stubEnv('JWT_PUBLIC_KEY_PATH', '/does/not/exist');

  const token = new JwtAccessTokens().sign('user-id');
  expect(new JwtAccessTokens().verify(token)).toBe('user-id');
});

it('accepts quoted PEM values with escaped CRLF line breaks', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  vi.stubEnv('JWT_PRIVATE_KEY', `"${privateKey.replaceAll('\n', '\\r\\n')}"`);
  vi.stubEnv('JWT_PUBLIC_KEY', `'${publicKey.replaceAll('\n', '\r\n')}'`);

  const token = new JwtAccessTokens().sign('user-id');
  expect(new JwtAccessTokens().verify(token)).toBe('user-id');
});

it('falls back to key files when the PEM values are blank', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const directory = await mkdtemp(join(tmpdir(), 'ct-jwt-env-'));
  try {
    const privatePath = join(directory, 'secret.private');
    await writeFile(privatePath, privateKey);
    vi.stubEnv('JWT_PRIVATE_KEY', '   ');
    vi.stubEnv('JWT_PRIVATE_KEY_PATH', privatePath);
    vi.stubEnv('JWT_PUBLIC_KEY', publicKey);

    const token = new JwtAccessTokens().sign('user-id');
    expect(new JwtAccessTokens().verify(token)).toBe('user-id');
  } finally {
    await rm(directory, { recursive: true });
  }
});

it('names both configuration options when no key is configured', () => {
  vi.stubEnv('JWT_PRIVATE_KEY', undefined);
  vi.stubEnv('JWT_PRIVATE_KEY_PATH', undefined);
  expect(() => new JwtAccessTokens().sign('user-id')).toThrow(
    'JWT_PRIVATE_KEY or JWT_PRIVATE_KEY_PATH is required',
  );
});
