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
import { z } from 'zod';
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
import { parsePage } from './pagination.js';
import { throwSocialError, withImageStorage } from './social-http-errors.js';

const createPostBody = z.object({ description: z.string().nullish() });
const editPostBody = z.object({ description: z.unknown().nonoptional() });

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
    @Body() body: unknown,
    @UploadedFile() image?: { buffer: Buffer },
  ) {
    const parsed = createPostBody.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException('Description must be a string or null');
    }
    return withImageStorage(async () => {
      const result = await this.createPost.execute(
        request.authenticatedUserId,
        parsed.data.description ?? null,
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
    @Body() body: unknown,
  ) {
    const parsed = editPostBody.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Description is required');
    const result = await this.editPost.execute(
      id,
      request.authenticatedUserId,
      parsed.data.description,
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
  async list(
    @Query('limit') limit: unknown,
    @Query('offset') offset: unknown,
    @Query('authorId', new ParseUUIDPipe({ optional: true })) authorId?: string,
  ) {
    return this.listFor(authorId, parsePage(limit, offset));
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
