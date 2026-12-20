import {
  Body,
  ConflictException,
  Controller,
  HttpCode,
  Inject,
  Patch,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { maxImageBytes } from '../../application/storage/image-storage.js';
import { UpdateProfileAvatar } from '../../application/use-cases/update-profile-avatar.js';
import { UpdateProfile } from '../../application/use-cases/update-profile.js';
import { UsernameAlreadyInUseError } from '../../application/errors/registration-errors.js';
import { type AuthenticatedRequest, JwtAuthGuard } from './jwt-auth-guard.js';
import { throwSocialError, withImageStorage } from './social-http-errors.js';

@Controller('user')
@UseGuards(JwtAuthGuard)
export class UpdateProfileController {
  constructor(
    @Inject(UpdateProfile)
    private readonly updateProfile: UpdateProfile,
    @Inject(UpdateProfileAvatar)
    private readonly updateAvatar: UpdateProfileAvatar,
  ) {}

  @Patch()
  @HttpCode(204)
  @UseInterceptors(
    FileInterceptor('image', {
      limits: { fileSize: maxImageBytes + 1, fields: 0 },
    }),
  )
  async update(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
    @UploadedFile() image?: { buffer: Buffer },
  ) {
    if (request.is('application/json')) {
      const result = await this.updateProfile.execute(
        request.authenticatedUserId,
        body,
      );
      if (result.isLeft()) {
        if (result.value instanceof UsernameAlreadyInUseError) {
          throw new ConflictException(result.value.message);
        }
        throwSocialError(result.value);
      }
      return;
    }
    const result = await withImageStorage(() =>
      this.updateAvatar.execute(request.authenticatedUserId, image?.buffer),
    );
    if (result.isLeft()) throwSocialError(result.value);
  }
}
