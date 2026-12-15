import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { verify } from 'argon2';
import { RegistrationRepository } from '../src/application/repositories/registration-repository.js';
import { RegisterUser } from '../src/application/use-cases/register-user.js';
import { CryptographyModule } from '../src/infra/cryptography/cryptography-module.js';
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
