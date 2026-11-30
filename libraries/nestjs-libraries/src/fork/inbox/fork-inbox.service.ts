import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import { FacebookGraphClient } from '@gitroom/nestjs-libraries/fork/inbox/facebook-graph.client';
import { isForkInboxEnabled } from '@gitroom/nestjs-libraries/fork/config/fork-flags';

@Injectable()
export class ForkInboxService {
  constructor(private readonly _integrationService: IntegrationService) {}

  private assertEnabled() {
    if (!isForkInboxEnabled()) {
      throw new ForbiddenException('Fork inbox is disabled');
    }
  }

  private async withGraph<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e: any) {
      if (e instanceof HttpException) {
        throw e;
      }
      throw new BadGatewayException(
        e?.message || 'Facebook Graph request failed'
      );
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

  async listConversations(orgId: string, integrationId: string) {
    const { client } = await this.clientFor(orgId, integrationId);
    return this.withGraph(() => client.listConversations());
  }

  async listMessages(
    orgId: string,
    integrationId: string,
    conversationId: string
  ) {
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
    const { client } = await this.clientFor(orgId, integrationId);
    return this.withGraph(async () => {
      let psid = recipientPsid;
      if (!psid) {
        const conversations = await client.listConversations(50);
        const match = conversations.find((c) => c.id === conversationId);
        psid = match?.participantId;
      }
      if (!psid) {
        throw new BadRequestException(
          'Could not resolve Messenger recipient; pass recipientPsid'
        );
      }
      await client.sendMessage(psid, message.trim());
      return { ok: true };
    });
  }

  async subscribe(orgId: string, integrationId: string) {
    const { client } = await this.clientFor(orgId, integrationId);
    await this.withGraph(() => client.subscribeAppToPage());
    return { ok: true };
  }

  async listPosts(orgId: string, integrationId: string) {
    const { client } = await this.clientFor(orgId, integrationId);
    return this.withGraph(() => client.listPosts());
  }

  async listComments(orgId: string, integrationId: string, postId: string) {
    const { client } = await this.clientFor(orgId, integrationId);
    return this.withGraph(() => client.listComments(postId));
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
    const { client } = await this.clientFor(orgId, integrationId);
    await this.withGraph(() => client.setCommentHidden(commentId, hidden));
    return { ok: true, hidden };
  }

  async deleteComment(
    orgId: string,
    integrationId: string,
    commentId: string
  ) {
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
