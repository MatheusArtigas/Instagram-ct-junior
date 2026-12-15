export class EmailAlreadyInUseError extends Error {
  override readonly name = 'EmailAlreadyInUseError' as const;

  constructor() {
    super('Email is already in use');
  }
}

export class UsernameAlreadyInUseError extends Error {
  override readonly name = 'UsernameAlreadyInUseError' as const;

  constructor() {
    super('Username is already in use');
  }
}

export class InvalidPasswordError extends Error {
  override readonly name = 'InvalidPasswordError' as const;

  constructor() {
    super(
      'Password must contain 6 to 60 characters and at least one special character',
    );
  }
}

export class InvalidRegistrationDataError extends Error {
  override readonly name = 'InvalidRegistrationDataError' as const;

  constructor() {
    super('Email, password, username and display name must be strings');
  }
}
