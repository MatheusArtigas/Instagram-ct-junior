import { Injectable } from '@nestjs/common';
import {
  createPrivateKey,
  createPublicKey,
  sign,
  verify,
  type KeyObject,
} from 'node:crypto';
import { readFileSync } from 'node:fs';
import { AccessTokenSigner } from '../../application/cryptography/access-token-signer.js';

const header = Buffer.from(
  JSON.stringify({ alg: 'RS256', typ: 'JWT' }),
).toString('base64url');
const lifetimeSeconds = 2 * 60 * 60;

@Injectable()
export class JwtAccessTokens extends AccessTokenSigner {
  private privateKey?: KeyObject;
  private publicKey?: KeyObject;

  private getPublicKey(): KeyObject {
    if (!this.publicKey) {
      const key = createPublicKey(readKey('JWT_PUBLIC_KEY'));
      assertRsaKey(key);
      this.publicKey = key;
    }
    return this.publicKey;
  }

  private getPrivateKey(): KeyObject {
    if (!this.privateKey) {
      const key = createPrivateKey(readKey('JWT_PRIVATE_KEY'));
      assertRsaKey(key);
      if (!createPublicKey(key).equals(this.getPublicKey())) {
        throw new Error(
          'JWT private key does not match the configured public key',
        );
      }
      this.privateKey = key;
    }
    return this.privateKey;
  }

  sign(userId: string): string {
    const payload = Buffer.from(
      JSON.stringify({
        sub: userId,
        exp: Math.floor(Date.now() / 1000) + lifetimeSeconds,
      }),
    ).toString('base64url');
    const message = `${header}.${payload}`;
    const signature = sign(
      'RSA-SHA256',
      Buffer.from(message),
      this.getPrivateKey(),
    );
    return `${message}.${signature.toString('base64url')}`;
  }

  verify(token: string): string | null {
    if (token.length > 8192) return null;
    const segments = token.split('.');
    if (segments.length !== 3) return null;
    const [encodedHeader, payload, signature] = segments;
    if (
      encodedHeader !== header ||
      !/^[\w-]+$/.test(payload) ||
      !/^[\w-]+$/.test(signature)
    ) {
      return null;
    }

    const signatureBytes = Buffer.from(signature, 'base64url');
    if (
      signatureBytes.toString('base64url') !== signature ||
      !verify(
        'RSA-SHA256',
        Buffer.from(`${header}.${payload}`),
        this.getPublicKey(),
        signatureBytes,
      )
    ) {
      return null;
    }

    try {
      const claims: unknown = JSON.parse(
        Buffer.from(payload, 'base64url').toString('utf8'),
      );
      if (
        claims &&
        typeof claims === 'object' &&
        'sub' in claims &&
        typeof claims.sub === 'string' &&
        claims.sub.length > 0 &&
        'exp' in claims &&
        typeof claims.exp === 'number' &&
        Number.isSafeInteger(claims.exp) &&
        claims.exp > Math.floor(Date.now() / 1000)
      ) {
        return claims.sub;
      }
    } catch {
      return null;
    }
    return null;
  }
}

// Hosts with an ephemeral filesystem, such as Render, get the PEM contents from
// environment secrets; *_PATH remains supported for local runs. Values pasted
// in a dashboard may be quoted or carry escaped line breaks.
function readKey(name: 'JWT_PUBLIC_KEY' | 'JWT_PRIVATE_KEY'): string | Buffer {
  const pem = process.env[name]
    ?.trim()
    .replace(/^(["'])([\s\S]*)\1$/, '$2')
    .replaceAll('\\r\\n', '\n')
    .replaceAll('\\n', '\n')
    .trim();
  if (pem) return pem;
  const path = process.env[`${name}_PATH`];
  if (!path) throw new Error(`${name} or ${name}_PATH is required`);
  return readFileSync(path);
}

function assertRsaKey(key: KeyObject): void {
  if (
    key.asymmetricKeyType !== 'rsa' ||
    (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
  ) {
    throw new Error('JWT keys must be RSA keys of at least 2048 bits');
  }
}
