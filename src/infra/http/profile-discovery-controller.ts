import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ImageStorage } from '../../application/storage/image-storage.js';
import { SearchProfiles } from '../../application/use-cases/search-profiles.js';
import { JwtAuthGuard } from './jwt-auth-guard.js';
import { parsePage } from './pagination.js';
import { withImageStorage } from './social-http-errors.js';

@Controller('profiles')
@UseGuards(JwtAuthGuard)
export class ProfileDiscoveryController {
  constructor(
    @Inject(SearchProfiles) private readonly searchProfiles: SearchProfiles,
    @Inject(ImageStorage) private readonly images: ImageStorage,
  ) {}

  @Get()
  async list(
    @Query('search') search: unknown,
    @Query('username') username: unknown,
    @Query('limit') limit: unknown,
    @Query('offset') offset: unknown,
  ) {
    const page = parsePage(limit, offset) ?? { limit: 20, offset: 0 };
    const result = await this.searchProfiles.execute(
      search,
      username,
      page.limit,
      page.offset,
    );
    if (result.isLeft()) throw new BadRequestException(result.value.message);
    return withImageStorage(() =>
      Promise.all(
        result.value.map(async ({ avatarKey, ...profile }) => ({
          ...profile,
          avatarUrl: avatarKey
            ? await this.images.url(avatarKey)
            : profile.avatarUrl,
        })),
      ),
    );
  }
}
