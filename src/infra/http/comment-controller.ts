import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { CreateComment } from '../../application/use-cases/create-comment.js';
import { DeleteComment } from '../../application/use-cases/delete-comment.js';
import { ListComments } from '../../application/use-cases/list-comments.js';
import { type AuthenticatedRequest, JwtAuthGuard } from './jwt-auth-guard.js';
import { parsePage } from './pagination.js';
import { throwSocialError } from './social-http-errors.js';

@Controller('post/:postId/comments')
@UseGuards(JwtAuthGuard)
export class CommentController {
  constructor(
    @Inject(CreateComment) private readonly createComment: CreateComment,
    @Inject(DeleteComment) private readonly deleteComment: DeleteComment,
    @Inject(ListComments) private readonly listComments: ListComments,
  ) {}

  @Get()
  async list(
    @Param('postId', ParseUUIDPipe) postId: string,
    @Query('limit') limit: unknown,
    @Query('offset') offset: unknown,
  ) {
    const page = parsePage(limit, offset) ?? { limit: 20, offset: 0 };
    const result = await this.listComments.execute(
      postId,
      page.limit,
      page.offset,
    );
    if (result.isLeft()) throwSocialError(result.value);
    return result.value;
  }

  @Post()
  async create(
    @Param('postId', ParseUUIDPipe) postId: string,
    @Req() request: AuthenticatedRequest,
    @Body('text') text: unknown,
  ) {
    const result = await this.createComment.execute(
      postId,
      request.authenticatedUserId,
      text,
    );
    if (result.isLeft()) throwSocialError(result.value);
    return result.value;
  }

  @Delete(':id')
  @HttpCode(204)
  async delete(
    @Param('postId', ParseUUIDPipe) postId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const result = await this.deleteComment.execute(
      postId,
      id,
      request.authenticatedUserId,
    );
    if (result.isLeft()) throwSocialError(result.value);
  }
}
