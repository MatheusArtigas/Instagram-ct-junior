import { Controller, Get, Header, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, type AuthenticatedRequest } from './jwt-auth-guard.js';

@Controller('me')
@UseGuards(JwtAuthGuard)
export class MeController {
  @Get()
  @Header('Cache-Control', 'no-store')
  handle(@Req() request: AuthenticatedRequest) {
    return { id: request.authenticatedUserId };
  }
}
