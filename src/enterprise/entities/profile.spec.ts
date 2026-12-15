import { vi } from 'vitest';
import { Profile, type CreateProfileProps } from './profile.js';

const validProps = {
  userId: 'user-123',
  username: 'Maria_CT',
  displayName: '  Maria Júnior  ',
};

function createProfile(overrides: Partial<CreateProfileProps> = {}) {
  const result = Profile.create({ ...validProps, ...overrides });
  if (result.isLeft()) throw result.value;
  return result.value;
}

afterEach(() => vi.useRealTimers());

describe('Profile', () => {
  it('creates identity, normalizes public fields and defaults optional fields to null', () => {
    const profile = createProfile();
    expect(profile.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(profile.id).not.toBe(createProfile().id);
    expect(profile.userId).toBe('user-123');
    expect(profile.username).toBe('maria_ct');
    expect(profile.displayName).toBe('Maria Júnior');
    expect(profile.bio).toBeNull();
    expect(profile.avatarUrl).toBeNull();
    expect(profile.createdAt).toEqual(profile.updatedAt);
  });

  it.each([
    { userId: ' ' },
    { username: '' },
    { username: 'ab' },
    { username: 'abc\n' },
    { username: 'a'.repeat(31) },
    { username: 'name.space' },
    { username: 'ábc' },
    { username: ' abc' },
    { username: 'a b' },
    { displayName: '   ' },
    { displayName: 'a'.repeat(81) },
    { bio: 'a'.repeat(161) },
    { bio: 'bio\0' },
    { avatarUrl: 'https://example.com/\0' },
  ])('rejects invalid fields: %j', (props) => {
    expect(Profile.create({ ...validProps, ...props }).isLeft()).toBe(true);
  });

  it.each([3, 30])('accepts username boundary %i', (length) => {
    expect(
      createProfile({ username: 'a'.repeat(length) }).username,
    ).toHaveLength(length);
  });

  it.each([1, 80])('accepts display name boundary %i', (length) => {
    expect(
      createProfile({ displayName: 'a'.repeat(length) }).displayName,
    ).toHaveLength(length);
  });

  it('counts Unicode code points in display name and bio on creation and changes', () => {
    const profile = createProfile({
      displayName: '😀'.repeat(80),
      bio: '😀'.repeat(160),
    });
    expect(profile.rename('😀'.repeat(81)).isLeft()).toBe(true);
    expect(profile.updateBio('😀'.repeat(161)).isLeft()).toBe(true);
    expect(profile.rename('😀'.repeat(79)).isRight()).toBe(true);
    expect(profile.updateBio('😀'.repeat(159)).isRight()).toBe(true);
    expect(profile.rename('😀'.repeat(80)).isRight()).toBe(true);
    expect(profile.updateBio('😀'.repeat(160)).isRight()).toBe(true);
    expect(
      Profile.create({ ...validProps, displayName: '😀'.repeat(81) }).isLeft(),
    ).toBe(true);
    expect(
      Profile.create({ ...validProps, bio: '😀'.repeat(161) }).isLeft(),
    ).toBe(true);
  });

  it('allows repeated display names and bio at its boundary', () => {
    expect(createProfile().displayName).toBe(createProfile().displayName);
    expect(createProfile({ bio: 'a'.repeat(160) }).bio).toHaveLength(160);
  });

  it('changes public fields, clears optional fields and preserves identity', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01'));
    const profile = createProfile();
    const id = profile.id;
    const createdAt = profile.createdAt;
    vi.setSystemTime(new Date('2026-02-01'));
    expect(profile.rename(' João ').isRight()).toBe(true);
    expect(profile.changeUsername('JOAO_123').isRight()).toBe(true);
    expect(profile.updateBio('Hello').isRight()).toBe(true);
    expect(
      profile.changeAvatar('https://example.com/avatar.png').isRight(),
    ).toBe(true);
    expect(profile.displayName).toBe('João');
    expect(profile.username).toBe('joao_123');
    expect(profile.bio).toBe('Hello');
    expect(profile.avatarUrl).toBe('https://example.com/avatar.png');
    expect(profile.updateBio(null).isRight()).toBe(true);
    expect(profile.changeAvatar(null).isRight()).toBe(true);
    expect(profile.bio).toBeNull();
    expect(profile.avatarUrl).toBeNull();
    expect(profile.id).toBe(id);
    expect(profile.userId).toBe(validProps.userId);
    expect(profile.createdAt).toEqual(createdAt);
    expect(profile.updatedAt).toEqual(new Date('2026-02-01'));
  });

  it('keeps all state unchanged on invalid changes or normalized no-ops', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01'));
    const profile = createProfile();
    const before = profile.toJSON();
    vi.setSystemTime(new Date('2026-02-01'));
    expect(profile.rename(' ').isLeft()).toBe(true);
    expect(profile.changeUsername('bad username').isLeft()).toBe(true);
    expect(profile.updateBio('a'.repeat(161)).isLeft()).toBe(true);
    expect(profile.changeUsername('MARIA_CT').isRight()).toBe(true);
    expect(profile.rename(' Maria Júnior ').isRight()).toBe(true);
    expect(profile.updateBio(null).isRight()).toBe(true);
    expect(profile.changeAvatar(null).isRight()).toBe(true);
    expect(profile.toJSON()).toEqual(before);
  });

  it('restores existing state and protects dates and identity from external mutation', () => {
    const snapshot = {
      id: 'existing-profile',
      ...validProps,
      bio: 'Bio',
      avatarUrl: null,
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-02-01'),
    };
    const result = Profile.restore(snapshot);
    if (result.isLeft()) throw result.value;
    const profile = result.value;
    snapshot.createdAt.setFullYear(2000);
    snapshot.username = 'other';
    profile.createdAt.setFullYear(2001);
    profile.updatedAt.setFullYear(2001);
    profile.toJSON().createdAt.setFullYear(2001);
    expect(profile.id).toBe('existing-profile');
    expect(profile.username).toBe('maria_ct');
    expect(profile.createdAt).toEqual(new Date('2026-01-01'));
    expect(profile.updatedAt).toEqual(new Date('2026-02-01'));
    for (const key of ['id', 'userId', 'createdAt']) {
      expect(Reflect.set(profile, key, 'replacement')).toBe(false);
    }
  });

  it.each([
    { id: ' ' },
    { createdAt: new Date(NaN) },
    { updatedAt: new Date(NaN) },
    { updatedAt: new Date('2025-01-01') },
    { username: 'invalid username' },
  ])('rejects invalid persisted data', (overrides) => {
    expect(
      Profile.restore({
        id: 'profile',
        ...validProps,
        bio: null,
        avatarUrl: null,
        createdAt: new Date('2026-01-01'),
        updatedAt: new Date('2026-02-01'),
        ...overrides,
      }).isLeft(),
    ).toBe(true);
  });
});
