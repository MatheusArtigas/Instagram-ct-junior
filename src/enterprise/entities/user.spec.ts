import { User } from './user.js';

function createUser() {
  const result = User.create({
    email: '  PERSON@Example.com  ',
    passwordHash: 'hashed-secret',
  });
  if (result.isLeft()) throw result.value;
  return result.value;
}

describe('User', () => {
  it.each([
    'name',
    '@domain',
    'name@',
    'name@@domain',
    'na me@domain',
    'name@do main',
  ])('rejects malformed email on creation and restore: %j', (email) => {
    expect(User.create({ email, passwordHash: 'hash' }).isLeft()).toBe(true);
    expect(
      User.restore({
        id: 'user',
        email,
        passwordHash: 'hash',
        createdAt: new Date(0),
        updatedAt: new Date(0),
      }).isLeft(),
    ).toBe(true);
  });

  it.each(['name@domain', 'name+tag@domain.com'])(
    'accepts the simple email format: %j',
    (email) => {
      expect(User.create({ email, passwordHash: 'hash' }).isRight()).toBe(true);
    },
  );

  it('creates distinct identities and normalizes email', () => {
    const user = createUser();
    expect(user.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(user.id).not.toBe(createUser().id);
    expect(user.email).toBe('person@example.com');
    expect(user.passwordHash).toBe('hashed-secret');
    expect(user.createdAt).toEqual(user.updatedAt);
  });

  it.each([
    { email: '  ', passwordHash: 'hash' },
    { email: 'a@example.com', passwordHash: ' ' },
  ])('rejects missing account data: %j', (props) => {
    expect(User.create(props).isLeft()).toBe(true);
  });

  it('restores identity and timestamps without retaining mutable input', () => {
    const createdAt = new Date('2026-01-01');
    const snapshot = {
      id: 'existing-user',
      email: ' PERSON@EXAMPLE.COM ',
      passwordHash: 'hash',
      createdAt,
      updatedAt: new Date('2026-02-01'),
    };
    const result = User.restore(snapshot);
    if (result.isLeft()) throw result.value;
    const user = result.value;
    snapshot.email = 'other@example.com';
    createdAt.setFullYear(2000);
    user.createdAt.setFullYear(2001);
    user.updatedAt.setFullYear(2001);
    expect(user.id).toBe('existing-user');
    expect(user.email).toBe('person@example.com');
    expect(user.createdAt).toEqual(new Date('2026-01-01'));
    expect(user.updatedAt).toEqual(new Date('2026-02-01'));
    expect(Reflect.set(user, 'id', 'other-user')).toBe(false);
  });

  it.each([
    { id: ' ', createdAt: new Date(0), updatedAt: new Date(0) },
    { id: 'user', createdAt: new Date(NaN), updatedAt: new Date(0) },
    { id: 'user', createdAt: new Date(0), updatedAt: new Date(NaN) },
    { id: 'user', createdAt: new Date(100), updatedAt: new Date(0) },
  ])('rejects invalid persisted identity or timestamps', (metadata) => {
    expect(
      User.restore({
        email: 'a@example.com',
        passwordHash: 'hash',
        ...metadata,
      }).isLeft(),
    ).toBe(true);
  });

  it('does not expose credentials through JSON serialization', () => {
    const serialized = JSON.stringify(createUser());
    expect(serialized).toContain('person@example.com');
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('hashed-secret');
  });

  it('advances updatedAt only when account data changes', () => {
    const user = createUser();
    const createdAt = user.createdAt;
    const original = user.updatedAt;
    expect(user.changeEmail(' PERSON@EXAMPLE.COM ').isRight()).toBe(true);
    expect(user.changeEmail('invalid').isLeft()).toBe(true);
    expect(user.changePasswordHash(' ').isLeft()).toBe(true);
    expect(user.changePasswordHash('hashed-secret').isRight()).toBe(true);
    expect(user.updatedAt).toEqual(original);

    expect(user.changeEmail(' NEW@EXAMPLE.COM ').isRight()).toBe(true);
    expect(user.email).toBe('new@example.com');
    expect(user.updatedAt.getTime()).toBeGreaterThan(original.getTime());
    const afterEmail = user.updatedAt;
    expect(user.changePasswordHash('replacement-hash').isRight()).toBe(true);
    expect(user.passwordHash).toBe('replacement-hash');
    expect(user.updatedAt.getTime()).toBeGreaterThan(afterEmail.getTime());
    expect(user.createdAt).toEqual(createdAt);
  });
});
