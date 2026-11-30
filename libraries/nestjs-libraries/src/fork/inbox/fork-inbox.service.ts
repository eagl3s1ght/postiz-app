import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import {
  FacebookGraphClient,
  FacebookGraphError,
} from '@gitroom/nestjs-libraries/fork/inbox/facebook-graph.client';
import { isForkInboxEnabled } from '@gitroom/nestjs-libraries/fork/config/fork-flags';
import {
  assertCommentId,
  assertConversationId,
  assertPostId,
  assertPsid,
} from '@gitroom/nestjs-libraries/fork/inbox/graph-ids';

export type ForkInboxErrorCode =
  | 'missing_inbox_permissions'
  | 'reconnect_required'
  | 'outside_24h_window'
  | 'rate_limited'
  | 'graph_error';

@Injectable()
export class ForkInboxService {
  constructor(private readonly _integrationService: IntegrationService) {}

  private assertEnabled() {
    if (!isForkInboxEnabled()) {
      throw new ForbiddenException('Fork inbox is disabled');
    }
  }

  private mapGraphError(e: any): never {
    if (e instanceof HttpException) {
      throw e;
    }
    if (e instanceof FacebookGraphError || e?.name === 'FacebookGraphError') {
      const code = e.code as number | undefined;
      const sub = e.errorSubcode as number | undefined;
      const msg = String(e.message || '');

      // Token invalid / expired
      if (code === 190) {
        throw new ForbiddenException({
          statusCode: 403,
          message: 'Facebook access token invalid — reconnect the Page',
          forkCode: 'reconnect_required' as ForkInboxErrorCode,
        });
      }

      // Outside Messenger 24h messaging window
      if (
        sub === 2018278 ||
        /outside.*(24|twenty.?four).*hour/i.test(msg) ||
        /message.*tag/i.test(msg)
      ) {
        throw new BadRequestException({
          statusCode: 400,
          message:
            'Outside Messenger 24-hour messaging window — the customer must message first',
          forkCode: 'outside_24h_window' as ForkInboxErrorCode,
        });
      }

      // Missing permission / capability
      if (code === 10 || code === 200) {
        throw new ForbiddenException({
          statusCode: 403,
          message:
            'Missing inbox permissions — reconnect the Facebook Page to grant messaging/comment scopes',
          forkCode: 'missing_inbox_permissions' as ForkInboxErrorCode,
        });
      }

      // Rate limits / throttling
      if (code === 4 || code === 17 || code === 32 || code === 613) {
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            message: 'Facebook rate limit — slow down and retry',
            forkCode: 'rate_limited' as ForkInboxErrorCode,
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }

      throw new BadGatewayException({
        statusCode: 502,
        message: msg || 'Facebook Graph request failed',
        forkCode: 'graph_error' as ForkInboxErrorCode,
      });
    }

    // Validation errors from assert* already BadRequestException
    if (e instanceof BadRequestException) {
      throw e;
    }

    throw new BadGatewayException(
      e?.message || 'Facebook Graph request failed'
    );
  }

  private async withGraph<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e: any) {
      this.mapGraphError(e);
    }
  }

  private async clientFor(orgId: string, integrationId: string) {
    this.assertEnabled();
    const integration = await this._integrationService.getIntegrationById(
      orgId,
      integrationId
    );
    if (!integration || integration.deletedAt) {
      throw new NotFoundException('Integration not found');
    }
    if (integration.providerIdentifier !== 'facebook') {
      throw new BadRequestException(
        'Only Facebook Page integrations are supported'
      );
    }
    if (!integration.token || !integration.internalId) {
      throw new BadRequestException(
        'Facebook Page token missing; reconnect the channel'
      );
    }
    return {
      integration,
      client: new FacebookGraphClient(
        integration.internalId,
        integration.token
      ),
    };
  }

  async listConversations(
    orgId: string,
    integrationId: string,
    after?: string
  ) {
    const { client } = await this.clientFor(orgId, integrationId);
    return this.withGraph(() => client.listConversations(25, after));
  }

  async listMessages(
    orgId: string,
    integrationId: string,
    conversationId: string
  ) {
    assertConversationId(conversationId);
    const { client } = await this.clientFor(orgId, integrationId);
    return this.withGraph(() => client.listMessages(conversationId));
  }

  async reply(
    orgId: string,
    integrationId: string,
    conversationId: string,
    message: string,
    recipientPsid?: string
  ) {
    if (!message?.trim()) {
      throw new BadRequestException('Message is required');
    }
    assertConversationId(conversationId);
    const { client } = await this.clientFor(orgId, integrationId);
    return this.withGraph(async () => {
      let psid = recipientPsid;
      if (!psid) {
        const page = await client.listConversations(50);
        const match = page.data.find((c) => c.id === conversationId);
        psid = match?.participantId;
      }
      if (!psid) {
        throw new BadRequestException(
          'Could not resolve Messenger recipient; pass recipientPsid'
        );
      }
      assertPsid(psid);
      await client.sendMessage(psid, message.trim());
      return { ok: true };
    });
  }

  async subscribe(orgId: string, integrationId: string) {
    const { client } = await this.clientFor(orgId, integrationId);
    await this.withGraph(() => client.subscribeAppToPage());
    return { ok: true };
  }

  async listPosts(orgId: string, integrationId: string, after?: string) {
    const { client } = await this.clientFor(orgId, integrationId);
    return this.withGraph(() => client.listPosts(25, after));
  }

  async listComments(
    orgId: string,
    integrationId: string,
    postId: string,
    after?: string
  ) {
    const { client } = await this.clientFor(orgId, integrationId);
    assertPostId(client.pageId, postId);
    return this.withGraph(() => client.listComments(postId, 50, after));
  }

  async replyToComment(
    orgId: string,
    integrationId: string,
    commentId: string,
    message: string
  ) {
    if (!message?.trim()) {
      throw new BadRequestException('Message is required');
    }
    assertCommentId(commentId);
    const { client } = await this.clientFor(orgId, integrationId);
    await this.withGraph(() =>
      client.replyToComment(commentId, message.trim())
    );
    return { ok: true };
  }

  async hideComment(
    orgId: string,
    integrationId: string,
    commentId: string,
    hidden: boolean
  ) {
    assertCommentId(commentId);
    const { client } = await this.clientFor(orgId, integrationId);
    await this.withGraph(() => client.setCommentHidden(commentId, hidden));
    return { ok: true, hidden };
  }

  async deleteComment(
    orgId: string,
    integrationId: string,
    commentId: string
  ) {
    assertCommentId(commentId);
    const { client } = await this.clientFor(orgId, integrationId);
    await this.withGraph(() => client.deleteComment(commentId));
    return { ok: true };
  }

  async likeComment(
    orgId: string,
    integrationId: string,
    commentId: string,
    like: boolean
  ) {
    assertCommentId(commentId);
    const { client } = await this.clientFor(orgId, integrationId);
    await this.withGraph(async () => {
      if (like) {
        await client.likeComment(commentId);
      } else {
        await client.unlikeComment(commentId);
      }
    });
    return { ok: true, liked: like };
  }
}
