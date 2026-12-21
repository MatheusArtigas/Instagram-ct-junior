import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { CreateComment } from '../../application/use-cases/create-comment.js';
import { DeleteComment } from '../../application/use-cases/delete-comment.js';
import { type AuthenticatedRequest, JwtAuthGuard } from './jwt-auth-guard.js';
import { throwSocialError } from './social-http-errors.js';

@Controller('post/:postId/comments')
@UseGuards(JwtAuthGuard)
export class CommentController {
  constructor(
    @Inject(CreateComment) private readonly createComment: CreateComment,
    @Inject(DeleteComment) private readonly deleteComment: DeleteComment,
  ) {}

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
