import { Module } from '@nestjs/common';
import { RegistrationRepository } from '../application/repositories/registration-repository.js';
import { RegisterUser } from '../application/use-cases/register-user.js';
import { CryptographyModule } from './cryptography/cryptography-module.js';
import { PostgresRegistrationRepository } from './database/postgres-registration-repository.js';
import { RegisterUserController } from './http/register-user-controller.js';

@Module({
  imports: [CryptographyModule],
  controllers: [RegisterUserController],
  providers: [
    RegisterUser,
    {
      provide: RegistrationRepository,
      useClass: PostgresRegistrationRepository,
    },
  ],
})
export class AppModule {}
