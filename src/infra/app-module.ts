import { Module } from '@nestjs/common';
import { RegistrationRepository } from '../application/repositories/registration-repository.js';
import { LoginRepository } from '../application/repositories/login-repository.js';
import { RegisterUser } from '../application/use-cases/register-user.js';
import { Login } from '../application/use-cases/login.js';
import { CryptographyModule } from './cryptography/cryptography-module.js';
import { PostgresRegistrationRepository } from './database/postgres-registration-repository.js';
import { RegisterUserController } from './http/register-user-controller.js';
import { LoginController } from './http/login-controller.js';
import { JwtAuthGuard } from './http/jwt-auth-guard.js';
import { MeController } from './http/me-controller.js';

@Module({
  imports: [CryptographyModule],
  controllers: [RegisterUserController, LoginController, MeController],
  providers: [
    RegisterUser,
    Login,
    JwtAuthGuard,
    PostgresRegistrationRepository,
    { provide: LoginRepository, useExisting: PostgresRegistrationRepository },
    {
      provide: RegistrationRepository,
      useExisting: PostgresRegistrationRepository,
    },
  ],
})
export class AppModule {}
