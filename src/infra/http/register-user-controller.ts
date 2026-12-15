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

@Controller('users')
export class RegisterUserController {
  constructor(
    @Inject(RegisterUser) private readonly registerUser: RegisterUser,
  ) {}

  @Post()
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
