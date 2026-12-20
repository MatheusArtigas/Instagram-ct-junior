import { randomUUID } from 'node:crypto';
import { type Either, left, right } from '../../core/either.js';

export interface CreateUserProps {
  email: string;
  passwordHash: string;
}

export interface UserSnapshot extends CreateUserProps {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

export class User {
  readonly #state: UserSnapshot;

  private constructor(state: UserSnapshot) {
    this.#state = {
      ...state,
      createdAt: new Date(state.createdAt),
      updatedAt: new Date(state.updatedAt),
    };
  }

  static create(props: CreateUserProps): Either<Error, User> {
    const now = new Date();
    return User.restore({
      email: props.email,
      passwordHash: props.passwordHash,
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
    });
  }

  static restore(snapshot: UserSnapshot): Either<Error, User> {
    const email = User.validateEmail(snapshot.email);
    if (email.isLeft()) return left(email.value);
    if (!snapshot.passwordHash.trim()) {
      return left(new Error('Password hash is required'));
    }
    if (!snapshot.id.trim()) return left(new Error('User ID is required'));
    if (
      !Number.isFinite(snapshot.createdAt.getTime()) ||
      !Number.isFinite(snapshot.updatedAt.getTime()) ||
      snapshot.updatedAt < snapshot.createdAt
    ) {
      return left(new Error('Invalid user timestamps'));
    }

    return right(
      new User({
        id: snapshot.id,
        email: email.value,
        passwordHash: snapshot.passwordHash,
        createdAt: snapshot.createdAt,
        updatedAt: snapshot.updatedAt,
      }),
    );
  }

  static validateEmail(value: string): Either<Error, string> {
    const email = value.trim().toLowerCase();
    if (email.includes('\0') || !/^[^\s@]+@[^\s@]+$/.test(email)) {
      return left(
        new Error(
          'Email must contain a local part and a domain separated by @',
        ),
      );
    }
    return right(email);
  }

  changeEmail(value: string): Either<Error, void> {
    const email = User.validateEmail(value);
    if (email.isLeft()) return left(email.value);
    if (email.value !== this.email) {
      this.#state.email = email.value;
      this.touch();
    }
    return right(undefined);
  }

  changePasswordHash(passwordHash: string): Either<Error, void> {
    if (!passwordHash.trim())
      return left(new Error('Password hash is required'));
    if (passwordHash !== this.passwordHash) {
      this.#state.passwordHash = passwordHash;
      this.touch();
    }
    return right(undefined);
  }

  private touch(): void {
    this.#state.updatedAt = new Date(
      Math.max(Date.now(), this.#state.updatedAt.getTime() + 1),
    );
  }

  get id(): string {
    return this.#state.id;
  }
  get email(): string {
    return this.#state.email;
  }
  get passwordHash(): string {
    return this.#state.passwordHash;
  }
  get createdAt(): Date {
    return new Date(this.#state.createdAt);
  }
  get updatedAt(): Date {
    return new Date(this.#state.updatedAt);
  }

  toJSON() {
    return {
      id: this.id,
      email: this.email,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
