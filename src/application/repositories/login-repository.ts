export abstract class LoginRepository {
  abstract findCredentialsByEmail(
    email: string,
  ): Promise<{ id: string; passwordHash: string } | null>;
}
