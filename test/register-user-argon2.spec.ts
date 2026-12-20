import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { verify } from 'argon2';
import { RegistrationRepository } from '../src/application/repositories/registration-repository.js';
import { RegisterUser } from '../src/application/use-cases/register-user.js';
import { CryptographyModule } from '../src/infra/cryptography/cryptography-module.js';
import { RegisterUserController } from '../src/infra/http/register-user-controller.js';
import { InMemoryRegistrationRepository } from './repositories/in-memory-registration-repository.js';

it('registers with a real Argon2id hash of the complete password', async () => {
  const repository = new InMemoryRegistrationRepository();
  const module = await Test.createTestingModule({
    imports: [CryptographyModule],
    providers: [
      RegisterUser,
      { provide: RegistrationRepository, useValue: repository },
    ],
  }).compile();
  try {
    const password = ' ' + '🔑'.repeat(58) + ' ';
    const result = await module.get(RegisterUser).execute({
      email: 'person@example.com',
      username: 'person',
      displayName: 'Person',
      password,
    });
    if (result.isLeft()) throw result.value;
    const { passwordHash } = repository.users[0];
    expect(passwordHash).toMatch(/^\$argon2id\$/);
    expect(await verify(passwordHash, password)).toBe(true);
    expect(await verify(passwordHash, password.trim())).toBe(false);
    expect(JSON.stringify(result.value)).not.toContain(passwordHash);
  } finally {
    await module.close();
  }
});

it('serves the required public POST /user registration endpoint', async () => {
  const repository = new InMemoryRegistrationRepository();
  const module = await Test.createTestingModule({
    imports: [CryptographyModule],
    controllers: [RegisterUserController],
    providers: [
      RegisterUser,
      { provide: RegistrationRepository, useValue: repository },
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  try {
    await app.listen(0, '127.0.0.1');
    const baseUrl = await app.getUrl();
    const post = (path: string, body: object) =>
      fetch(baseUrl + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    const input = {
      email: 'person@example.com',
      username: 'person',
      password: 'secret!',
    };

    const created = await post('/user', input);
    expect(created.status).toBe(201);
    const payload = await created.json();
    expect(payload.profile).toMatchObject({
      username: 'person',
      displayName: 'person',
    });
    expect(payload.user).not.toHaveProperty('passwordHash');
    expect((await post('/user', input)).status).toBe(409);
    expect(
      (await post('/user', { ...input, email: 'other@example.com' })).status,
    ).toBe(409);
    expect((await post('/user', { ...input, password: 'weak' })).status).toBe(
      400,
    );
    const customProfile = {
      ...input,
      email: 'another@example.com',
      username: 'another',
      displayName: 'Another Person',
    };
    expect((await post('/users', customProfile)).status).toBe(404);
    const createdWithName = await post('/user', customProfile);
    expect(createdWithName.status).toBe(201);
    expect((await createdWithName.json()).profile.displayName).toBe(
      'Another Person',
    );
  } finally {
    await app.close();
  }
});
