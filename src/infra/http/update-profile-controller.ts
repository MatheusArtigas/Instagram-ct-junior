import {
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
import { type AuthenticatedRequest, JwtAuthGuard } from './jwt-auth-guard.js';
import { throwSocialError, withImageStorage } from './social-http-errors.js';

@Controller('user')
@UseGuards(JwtAuthGuard)
export class UpdateProfileController {
  constructor(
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
    @UploadedFile() image?: { buffer: Buffer },
  ) {
    const result = await withImageStorage(() =>
      this.updateAvatar.execute(request.authenticatedUserId, image?.buffer),
    );
    if (result.isLeft()) throwSocialError(result.value);
  }
}
