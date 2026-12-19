import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Inject,
  Post,
} from '@nestjs/common';
import {
  EmailAlreadyInUseError,
  UsernameAlreadyInUseError,
} from '../../application/errors/registration-errors.js';
import {
  RegisterUser,
  type RegisterUserRequest,
} from '../../application/use-cases/register-user.js';

@Controller()
export class RegisterUserController {
  constructor(
    @Inject(RegisterUser) private readonly registerUser: RegisterUser,
  ) {}

  @Post('user')
  async register(
    @Body()
    body: Omit<RegisterUserRequest, 'displayName'> & {
      displayName?: string;
    },
  ) {
    return this.handle({
      ...body,
      displayName:
        body?.displayName === undefined ? body?.username : body.displayName,
    });
  }

  @Post('users')
  async handle(@Body() body: RegisterUserRequest) {
    const result = await this.registerUser.execute(body);
    if (result.isRight()) return result.value;

    const error = result.value;
    if (
      error instanceof EmailAlreadyInUseError ||
      error instanceof UsernameAlreadyInUseError
    ) {
      throw new ConflictException(error.message);
    }
    throw new BadRequestException(error.message);
  }
}
