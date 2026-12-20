import { randomUUID } from 'node:crypto';
import { type Either, left, right } from '../../core/either.js';

export interface CreateProfileProps {
  userId: string;
  username: string;
  displayName: string;
  bio?: string | null;
  avatarUrl?: string | null;
}

interface ProfileFields {
  username: string;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
}

export interface ProfileSnapshot extends ProfileFields {
  id: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
}

export class Profile {
  readonly #state: ProfileSnapshot;

  private constructor(state: ProfileSnapshot) {
    this.#state = {
      ...state,
      createdAt: new Date(state.createdAt),
      updatedAt: new Date(state.updatedAt),
    };
  }

  private static validate(fields: ProfileFields): Either<Error, ProfileFields> {
    const username = fields.username.toLowerCase();
    const displayName = fields.displayName.trim();
    if (
      displayName.includes('\0') ||
      fields.bio?.includes('\0') ||
      fields.avatarUrl?.includes('\0')
    ) {
      return left(new Error('Profile fields must not contain NUL characters'));
    }
    const unpairedSurrogate = /[\uD800-\uDFFF]/u;
    if (
      unpairedSurrogate.test(displayName) ||
      (fields.bio !== null && unpairedSurrogate.test(fields.bio)) ||
      (fields.avatarUrl !== null && unpairedSurrogate.test(fields.avatarUrl))
    ) {
      return left(new Error('Profile fields must contain valid Unicode'));
    }
    if (
      username.length < 3 ||
      username.length > 30 ||
      /[^a-z0-9_]/.test(username)
    ) {
      return left(
        new Error(
          'Username must contain 3 to 30 letters, digits or underscores',
        ),
      );
    }
    const displayNameLength = Array.from(displayName).length;
    if (displayNameLength < 1 || displayNameLength > 80) {
      return left(new Error('Display name must contain 1 to 80 characters'));
    }
    if (fields.bio !== null && Array.from(fields.bio).length > 160) {
      return left(new Error('Bio must contain at most 160 characters'));
    }

    return right({
      username,
      displayName,
      bio: fields.bio,
      avatarUrl: fields.avatarUrl,
    });
  }

  static create(props: CreateProfileProps): Either<Error, Profile> {
    const now = new Date();
    return Profile.restore({
      id: randomUUID(),
      userId: props.userId,
      username: props.username,
      displayName: props.displayName,
      bio: props.bio ?? null,
      avatarUrl: props.avatarUrl ?? null,
      createdAt: now,
      updatedAt: now,
    });
  }

  static restore(snapshot: ProfileSnapshot): Either<Error, Profile> {
    if (!snapshot.id.trim()) return left(new Error('Profile ID is required'));
    if (!snapshot.userId.trim()) return left(new Error('User ID is required'));
    if (
      !Number.isFinite(snapshot.createdAt.getTime()) ||
      !Number.isFinite(snapshot.updatedAt.getTime()) ||
      snapshot.updatedAt < snapshot.createdAt
    ) {
      return left(new Error('Invalid profile timestamps'));
    }
    const fields = Profile.validate(snapshot);
    if (fields.isLeft()) return left(fields.value);

    return right(
      new Profile({
        ...fields.value,
        id: snapshot.id,
        userId: snapshot.userId,
        createdAt: snapshot.createdAt,
        updatedAt: snapshot.updatedAt,
      }),
    );
  }

  private change(fields: ProfileFields): Either<Error, void> {
    const result = Profile.validate(fields);
    if (result.isLeft()) return left(result.value);
    const next = result.value;
    if (
      next.username === this.username &&
      next.displayName === this.displayName &&
      next.bio === this.bio &&
      next.avatarUrl === this.avatarUrl
    )
      return right(undefined);

    Object.assign(this.#state, next);
    this.#state.updatedAt = new Date(
      Math.max(Date.now(), this.#state.updatedAt.getTime()),
    );
    return right(undefined);
  }

  rename(displayName: string): Either<Error, void> {
    return this.change({ ...this.#state, displayName });
  }

  changeUsername(username: string): Either<Error, void> {
    return this.change({ ...this.#state, username });
  }

  updateBio(bio: string | null): Either<Error, void> {
    return this.change({ ...this.#state, bio });
  }

  changeAvatar(avatarUrl: string | null): Either<Error, void> {
    return this.change({ ...this.#state, avatarUrl });
  }

  get id(): string {
    return this.#state.id;
  }
  get userId(): string {
    return this.#state.userId;
  }
  get username(): string {
    return this.#state.username;
  }
  get displayName(): string {
    return this.#state.displayName;
  }
  get bio(): string | null {
    return this.#state.bio;
  }
  get avatarUrl(): string | null {
    return this.#state.avatarUrl;
  }
  get createdAt(): Date {
    return new Date(this.#state.createdAt);
  }
  get updatedAt(): Date {
    return new Date(this.#state.updatedAt);
  }

  toJSON(): ProfileSnapshot {
    return {
      id: this.id,
      userId: this.userId,
      username: this.username,
      displayName: this.displayName,
      bio: this.bio,
      avatarUrl: this.avatarUrl,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
