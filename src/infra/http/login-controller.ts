import {
  Body,
  Controller,
  Header,
  HttpCode,
  Inject,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { Login } from '../../application/use-cases/login.js';

@Controller('login')
export class LoginController {
  constructor(@Inject(Login) private readonly login: Login) {}

  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async handle(@Body() body: unknown) {
    const result = await this.login.execute(body);
    if (result.isLeft()) throw new UnauthorizedException(result.value.message);
    return result.value;
  }
}
