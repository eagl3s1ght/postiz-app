import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Organization } from '@prisma/client';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { ForkInboxService } from '@gitroom/nestjs-libraries/fork/inbox/fork-inbox.service';
import {
  ForkCommentLikeDto,
  ForkCommentReplyDto,
  ForkCommentVisibilityDto,
  ForkInboxReplyDto,
} from '@gitroom/nestjs-libraries/dtos/fork/inbox.dto';

@ApiTags('Fork Inbox')
@Controller('/fork/inbox')
export class ForkInboxController {
  constructor(private readonly _inbox: ForkInboxService) {}

  @Get('/:integrationId/conversations')
  listConversations(
    @GetOrgFromRequest() org: Organization,
    @Param('integrationId') integrationId: string,
    @Query('after') after?: string
  ) {
    return this._inbox.listConversations(org.id, integrationId, after);
  }

  @Get('/:integrationId/conversations/:conversationId/messages')
  listMessages(
    @GetOrgFromRequest() org: Organization,
    @Param('integrationId') integrationId: string,
    @Param('conversationId') conversationId: string
  ) {
    return this._inbox.listMessages(org.id, integrationId, conversationId);
  }

  @Post('/:integrationId/conversations/:conversationId/messages')
  reply(
    @GetOrgFromRequest() org: Organization,
    @Param('integrationId') integrationId: string,
    @Param('conversationId') conversationId: string,
    @Body() body: ForkInboxReplyDto
  ) {
    return this._inbox.reply(
      org.id,
      integrationId,
      conversationId,
      body.message,
      body.recipientPsid
    );
  }

  @Post('/:integrationId/subscribe')
  subscribe(
    @GetOrgFromRequest() org: Organization,
    @Param('integrationId') integrationId: string
  ) {
    return this._inbox.subscribe(org.id, integrationId);
  }

  @Get('/:integrationId/posts')
  listPosts(
    @GetOrgFromRequest() org: Organization,
    @Param('integrationId') integrationId: string,
    @Query('after') after?: string
  ) {
    return this._inbox.listPosts(org.id, integrationId, after);
  }

  @Get('/:integrationId/posts/:postId/comments')
  listComments(
    @GetOrgFromRequest() org: Organization,
    @Param('integrationId') integrationId: string,
    @Param('postId') postId: string,
    @Query('after') after?: string
  ) {
    return this._inbox.listComments(org.id, integrationId, postId, after);
  }

  @Post('/:integrationId/comments/:commentId/reply')
  replyComment(
    @GetOrgFromRequest() org: Organization,
    @Param('integrationId') integrationId: string,
    @Param('commentId') commentId: string,
    @Body() body: ForkCommentReplyDto
  ) {
    return this._inbox.replyToComment(
      org.id,
      integrationId,
      commentId,
      body.message
    );
  }

  @Put('/:integrationId/comments/:commentId/visibility')
  setVisibility(
    @GetOrgFromRequest() org: Organization,
    @Param('integrationId') integrationId: string,
    @Param('commentId') commentId: string,
    @Body() body: ForkCommentVisibilityDto
  ) {
    return this._inbox.hideComment(
      org.id,
      integrationId,
      commentId,
      body.hidden
    );
  }

  @Delete('/:integrationId/comments/:commentId')
  deleteComment(
    @GetOrgFromRequest() org: Organization,
    @Param('integrationId') integrationId: string,
    @Param('commentId') commentId: string
  ) {
    return this._inbox.deleteComment(org.id, integrationId, commentId);
  }

  @Post('/:integrationId/comments/:commentId/like')
  like(
    @GetOrgFromRequest() org: Organization,
    @Param('integrationId') integrationId: string,
    @Param('commentId') commentId: string,
    @Body() body: ForkCommentLikeDto
  ) {
    return this._inbox.likeComment(
      org.id,
      integrationId,
      commentId,
      body.like !== false
    );
  }
}
