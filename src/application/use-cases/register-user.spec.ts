import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { RegisterUser, type RegisterUserRequest } from './register-user.js';
import { PasswordHasher } from '../cryptography/password-hasher.js';
import { RegistrationRepository } from '../repositories/registration-repository.js';
import {
  EmailAlreadyInUseError,
  InvalidPasswordError,
  InvalidRegistrationDataError,
  UsernameAlreadyInUseError,
} from '../errors/registration-errors.js';
import { InMemoryRegistrationRepository } from '../../../test/repositories/in-memory-registration-repository.js';

const validRequest = {
  email: '  PERSON@Example.com  ',
  password: 'valid password 123!',
  username: 'Maria_CT',
  displayName: '  Maria Júnior  ',
};

function setup() {
  const repository = new InMemoryRegistrationRepository();
  // A deterministic fake, never a production password hashing implementation.
  const hash = vi
    .fn<(password: string) => Promise<string>>()
    .mockResolvedValue('test-hash');
  const hasher: PasswordHasher = { hash };
  return {
    repository,
    hash,
    hasher,
    sut: new RegisterUser(repository, hasher),
  };
}

describe('RegisterUser', () => {
  it.each([
    null,
    undefined,
    {},
    'invalid',
    ...(['email', 'password', 'username', 'displayName'] as const).flatMap(
      (field) =>
        [
          undefined,
          null,
          123,
          true,
          {},
          Array.from({ length: 12 }, () => 'a'),
        ].map((value) => ({ ...validRequest, [field]: value })),
    ),
  ])('returns Left for missing or non-string input: %j', async (request) => {
    const { sut, repository, hash } = setup();
    const result = await sut.execute(request as unknown as RegisterUserRequest);
    expect(result.isLeft()).toBe(true);
    expect(result.value).toBeInstanceOf(InvalidRegistrationDataError);
    expect(hash).not.toHaveBeenCalled();
    expect(repository.users).toHaveLength(0);
    expect(repository.profiles).toHaveLength(0);
  });

  it('captures validated input before asynchronous dependencies run', async () => {
    const { sut, hash } = setup();
    const request = { ...validRequest };
    const pending = sut.execute(request);
    request.password = 'changed password';
    request.displayName = 'Changed name';
    request.email = 'changed@domain';
    request.username = 'changed_username';
    const result = await pending;
    if (result.isLeft()) throw result.value;
    expect(hash).toHaveBeenCalledExactlyOnceWith(validRequest.password);
    expect(result.value.user.email).toBe('person@example.com');
    expect(result.value.profile.username).toBe('maria_ct');
    expect(result.value.profile.displayName).toBe('Maria Júnior');
  });

  it('registers one user and their profile with normalized fields and no credentials in the response', async () => {
    const { repository, hash, sut } = setup();
    const result = await sut.execute(validRequest);
    if (result.isLeft()) throw result.value;
    expect(repository.users).toHaveLength(1);
    expect(repository.profiles).toHaveLength(1);
    expect(repository.users[0].passwordHash).toBe('test-hash');
    expect(hash).toHaveBeenCalledExactlyOnceWith(validRequest.password);
    expect(result.value.user.email).toBe('person@example.com');
    expect(result.value.profile.username).toBe('maria_ct');
    expect(result.value.profile.displayName).toBe('Maria Júnior');
    expect(result.value.profile.userId).toBe(result.value.user.id);
    expect(result.value.profile.bio).toBeNull();
    expect(result.value.profile.avatarUrl).toBeNull();
    expect(result.value.user).not.toHaveProperty('passwordHash');
    expect(result.value.user).not.toHaveProperty('password');
    expect(JSON.stringify(result.value)).not.toContain('test-hash');
    expect(JSON.stringify(result.value)).not.toContain(validRequest.password);
  });

  it.each([6, 60])('accepts password boundary %i unchanged', async (length) => {
    const { sut, hash } = setup();
    const password = ' ' + 'á'.repeat(length - 3) + '! ';
    expect((await sut.execute({ ...validRequest, password })).isRight()).toBe(
      true,
    );
    expect(hash).toHaveBeenCalledExactlyOnceWith(password);
  });

  it.each([0, 5, 61])(
    'rejects password length %i before hashing or persistence',
    async (length) => {
      const { sut, hash, repository } = setup();
      const result = await sut.execute({
        ...validRequest,
        password: length === 0 ? '' : 'a'.repeat(length - 1) + '!',
      });
      expect(result.isLeft()).toBe(true);
      expect(result.value).toBeInstanceOf(InvalidPasswordError);
      expect(hash).not.toHaveBeenCalled();
      expect(repository.users).toHaveLength(0);
      expect(repository.profiles).toHaveLength(0);
    },
  );

  it.each(['abc123', ' abc123 ', 'senhaÁ1'])(
    'rejects a password without punctuation or symbols: %j',
    async (password) => {
      const { sut, hash, repository } = setup();
      const result = await sut.execute({ ...validRequest, password });
      expect(result.value).toBeInstanceOf(InvalidPasswordError);
      expect(hash).not.toHaveBeenCalled();
      expect(repository.users).toHaveLength(0);
      expect(repository.profiles).toHaveLength(0);
    },
  );

  it.each([6, 60])(
    'accepts Unicode password boundary %i by code points',
    async (length) => {
      const { sut, hash } = setup();
      const password = '😀'.repeat(length);
      expect((await sut.execute({ ...validRequest, password })).isRight()).toBe(
        true,
      );
      expect(hash).toHaveBeenCalledExactlyOnceWith(password);
    },
  );

  it.each([5, 61])(
    'rejects Unicode password length %i by code points',
    async (length) => {
      const { sut, hash } = setup();
      const result = await sut.execute({
        ...validRequest,
        password: '😀'.repeat(length),
      });
      expect(result.value).toBeInstanceOf(InvalidPasswordError);
      expect(hash).not.toHaveBeenCalled();
    },
  );

  it.each([
    '',
    '   ',
    'name',
    '@domain',
    'name@',
    'name@@domain',
    'na me@domain',
    'name@do main',
    'name@do\nmain',
    'na\0me@domain',
  ])(
    'rejects malformed email %j before hashing or persistence',
    async (email) => {
      const { sut, hash, repository } = setup();
      expect((await sut.execute({ ...validRequest, email })).isLeft()).toBe(
        true,
      );
      expect(hash).not.toHaveBeenCalled();
      expect(repository.users).toHaveLength(0);
      expect(repository.profiles).toHaveLength(0);
    },
  );

  it.each(['name@domain', 'name+tag@domain.com', '  NAME@DOMAIN  '])(
    'accepts simple email %j',
    async (email) => {
      const { sut } = setup();
      expect((await sut.execute({ ...validRequest, email })).isRight()).toBe(
        true,
      );
    },
  );

  it('rejects an existing normalized email without hashing or saving again', async () => {
    const { sut, repository, hash } = setup();
    await sut.execute(validRequest);
    hash.mockClear();
    const result = await sut.execute({
      ...validRequest,
      email: 'PERSON@example.COM',
      username: 'another_user',
    });
    expect(result.value).toBeInstanceOf(EmailAlreadyInUseError);
    expect(hash).not.toHaveBeenCalled();
    expect(repository.users).toHaveLength(1);
    expect(repository.profiles).toHaveLength(1);
  });

  it('rejects an existing normalized username without creating an orphan user', async () => {
    const { sut, repository, hash } = setup();
    await sut.execute(validRequest);
    hash.mockClear();
    const result = await sut.execute({
      ...validRequest,
      email: 'other@domain',
      username: 'MARIA_CT',
    });
    expect(result.value).toBeInstanceOf(UsernameAlreadyInUseError);
    expect(hash).not.toHaveBeenCalled();
    expect(repository.users).toHaveLength(1);
    expect(repository.profiles).toHaveLength(1);
  });

  it.each([
    { username: 'a b' },
    { username: '' },
    { displayName: ' ' },
    { displayName: 'Maria\0Júnior' },
    { displayName: 'a'.repeat(81) },
  ])(
    'does not persist either entity for invalid profile fields: %j',
    async (overrides) => {
      const { sut, repository } = setup();
      expect(
        (await sut.execute({ ...validRequest, ...overrides })).isLeft(),
      ).toBe(true);
      expect(repository.users).toHaveLength(0);
      expect(repository.profiles).toHaveLength(0);
    },
  );

  it('allows the same display name on different accounts', async () => {
    const { sut, repository } = setup();
    expect((await sut.execute(validRequest)).isRight()).toBe(true);
    expect(
      (
        await sut.execute({
          ...validRequest,
          email: 'other@domain',
          username: 'another_user',
        })
      ).isRight(),
    ).toBe(true);
    expect(repository.profiles).toHaveLength(2);
  });

  it.each(['email', 'username'] as const)(
    'handles concurrent %s conflicts at commit without partial writes',
    async (field) => {
      const { sut, repository, hash } = setup();
      let entered = 0;
      let release: () => void = () => {};
      const barrier = new Promise<void>((resolve) => {
        release = resolve;
      });
      hash.mockImplementation(async () => {
        entered++;
        if (entered === 2) release();
        await barrier;
        return 'test-hash';
      });
      const second = {
        ...validRequest,
        email: field === 'email' ? 'person@example.com' : 'other@domain',
        username: field === 'username' ? 'MARIA_CT' : 'another_user',
      };
      const results = await Promise.all([
        sut.execute(validRequest),
        sut.execute(second),
      ]);
      expect(results.filter((result) => result.isRight())).toHaveLength(1);
      const failed = results.find((result) => result.isLeft());
      expect(failed?.value).toBeInstanceOf(
        field === 'email' ? EmailAlreadyInUseError : UsernameAlreadyInUseError,
      );
      expect(repository.users).toHaveLength(1);
      expect(repository.profiles).toHaveLength(1);
      expect(repository.profiles[0].userId).toBe(repository.users[0].id);
    },
  );

  it('does not persist when hashing fails', async () => {
    const { sut, hash, repository } = setup();
    const failure = new Error('Hashing unavailable');
    hash.mockRejectedValue(failure);
    await expect(sut.execute(validRequest)).rejects.toBe(failure);
    expect(repository.users).toHaveLength(0);
    expect(repository.profiles).toHaveLength(0);
  });

  it('does not persist when the hasher returns an empty hash', async () => {
    const { sut, hash, repository } = setup();
    hash.mockResolvedValue(' ');
    expect((await sut.execute(validRequest)).isLeft()).toBe(true);
    expect(repository.users).toHaveLength(0);
    expect(repository.profiles).toHaveLength(0);
  });

  it('propagates unexpected persistence failures and leaves the test store unchanged', async () => {
    const { sut, repository } = setup();
    const failure = new Error('Storage unavailable');
    repository.failure = failure;
    await expect(sut.execute(validRequest)).rejects.toBe(failure);
    expect(repository.users).toHaveLength(0);
    expect(repository.profiles).toHaveLength(0);
  });

  it('resolves dependencies through Nest injection tokens', async () => {
    const { repository, hasher } = setup();
    const module = await Test.createTestingModule({
      providers: [
        RegisterUser,
        { provide: RegistrationRepository, useValue: repository },
        { provide: PasswordHasher, useValue: hasher },
      ],
    }).compile();
    try {
      const result = await module.get(RegisterUser).execute(validRequest);
      expect(result.isRight()).toBe(true);
    } finally {
      await module.close();
    }
  });
});
