import {
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ImageStorage } from '../../application/storage/image-storage.js';
import { GetUserInfo } from '../../application/use-cases/get-user-info.js';
import { JwtAuthGuard } from './jwt-auth-guard.js';
import { throwSocialError, withImageStorage } from './social-http-errors.js';

@Controller('user-info')
@UseGuards(JwtAuthGuard)
export class UserInfoController {
  constructor(
    @Inject(GetUserInfo) private readonly getUserInfo: GetUserInfo,
    @Inject(ImageStorage) private readonly images: ImageStorage,
  ) {}

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) userId: string) {
    const result = await this.getUserInfo.execute(userId);
    if (result.isLeft()) throwSocialError(result.value);

    const { avatarKey, ...profile } = result.value;
    if (avatarKey) {
      profile.avatarUrl = await withImageStorage(() =>
        this.images.url(avatarKey),
      );
    }
    return profile;
  }
}
