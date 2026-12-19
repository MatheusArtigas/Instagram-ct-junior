import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ImageStorage,
  maxImageBytes,
} from '../../application/storage/image-storage.js';
import type { PostPage } from '../../application/repositories/post-repository.js';
import { CreatePost } from '../../application/use-cases/create-post.js';
import { DeletePost } from '../../application/use-cases/delete-post.js';
import { EditPost } from '../../application/use-cases/edit-post.js';
import { ListPosts } from '../../application/use-cases/list-posts.js';
import type { PostSnapshot } from '../../enterprise/entities/post.js';
import { type AuthenticatedRequest, JwtAuthGuard } from './jwt-auth-guard.js';
import { throwSocialError, withImageStorage } from './social-http-errors.js';

function parsePage(limit: unknown, offset: unknown): PostPage | undefined {
  if (limit === undefined && offset === undefined) return undefined;
  const size = limit === undefined ? 20 : parsePageNumber(limit);
  const start = offset === undefined ? 0 : parsePageNumber(offset);
  if (size < 1 || size > 100 || start > 2_147_483_647) {
    throw new BadRequestException(
      'Limit must be 1 to 100 and offset must be 0 to 2147483647',
    );
  }
  return { limit: size, offset: start };
}

function parsePageNumber(value: unknown): number {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new BadRequestException(
      'Limit and offset must be non-negative integers',
    );
  }
  return Number(value);
}

@Controller()
@UseGuards(JwtAuthGuard)
export class PostController {
  constructor(
    @Inject(CreatePost) private readonly createPost: CreatePost,
    @Inject(EditPost) private readonly editPost: EditPost,
    @Inject(DeletePost) private readonly deletePost: DeletePost,
    @Inject(ListPosts) private readonly listPosts: ListPosts,
    @Inject(ImageStorage) private readonly images: ImageStorage,
  ) {}

  @Post('post')
  @UseInterceptors(
    FileInterceptor('image', {
      limits: { fileSize: maxImageBytes + 1, fields: 1 },
    }),
  )
  async create(
    @Req() request: AuthenticatedRequest,
    @Body() body: { description?: unknown },
    @UploadedFile() image?: { buffer: Buffer },
  ) {
    return withImageStorage(async () => {
      const result = await this.createPost.execute(
        request.authenticatedUserId,
        body?.description ?? null,
        image?.buffer,
      );
      if (result.isLeft()) throwSocialError(result.value);
      return this.present(result.value);
    });
  }

  @Patch('post/:id')
  @HttpCode(204)
  async edit(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { description?: unknown },
  ) {
    if (body?.description === undefined)
      throw new BadRequestException('Description is required');
    const result = await this.editPost.execute(
      id,
      request.authenticatedUserId,
      body.description,
    );
    if (result.isLeft()) throwSocialError(result.value);
  }

  @Delete('post/:id')
  @HttpCode(200)
  async delete(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const result = await withImageStorage(() =>
      this.deletePost.execute(id, request.authenticatedUserId),
    );
    if (result.isLeft()) throwSocialError(result.value);
  }

  @Get('posts')
  async list(@Query('limit') limit: unknown, @Query('offset') offset: unknown) {
    return this.listFor(undefined, parsePage(limit, offset));
  }

  @Get('my-posts')
  async listMine(
    @Req() request: AuthenticatedRequest,
    @Query('limit') limit: unknown,
    @Query('offset') offset: unknown,
  ) {
    return this.listFor(request.authenticatedUserId, parsePage(limit, offset));
  }

  private async listFor(userId?: string, page?: PostPage) {
    return withImageStorage(async () => {
      const result = await this.listPosts.execute(userId, page);
      return Promise.all(result.value.map((post) => this.present(post)));
    });
  }

  private async present({ imageKey, ...post }: PostSnapshot) {
    return { ...post, imageUrl: await this.images.url(imageKey) };
  }
}
