import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAccessTokens } from '../cryptography/jwt-access-tokens.js';

export type AuthenticatedRequest = Request & { authenticatedUserId: string };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject(JwtAccessTokens) private readonly tokens: JwtAccessTokens,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const authorization = request.headers.authorization ?? '';
    const token = /^Bearer +([^\s,]+)$/i.exec(authorization)?.[1];
    const userId = token ? this.tokens.verify(token) : null;
    if (userId === null) {
      http.getResponse<Response>().setHeader('WWW-Authenticate', 'Bearer');
      throw new UnauthorizedException();
    }
    Object.assign(request, { authenticatedUserId: userId });
    return true;
  }
}
