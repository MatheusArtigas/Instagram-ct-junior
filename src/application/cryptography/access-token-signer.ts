export abstract class AccessTokenSigner {
  abstract sign(userId: string): string;
}
