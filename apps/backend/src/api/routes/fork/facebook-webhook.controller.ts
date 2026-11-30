import {
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  Logger,
  Post,
  Query,
  RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  verifyFacebookWebhookSignature,
  verifyFacebookWebhookVerifyToken,
} from '@gitroom/nestjs-libraries/fork/inbox/facebook-graph.client';
import { isForkInboxEnabled } from '@gitroom/nestjs-libraries/fork/config/fork-flags';

/**
 * Public Meta webhook endpoint (no AuthMiddleware).
 * Verify token + HMAC signature. Never logs tokens or secrets.
 */
@ApiTags('Fork Facebook Webhook')
@Controller('/fork/facebook/webhook')
export class ForkFacebookWebhookController {
  private readonly logger = new Logger(ForkFacebookWebhookController.name);

  @Get('/')
  verify(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string
  ) {
    if (!isForkInboxEnabled()) {
      throw new ForbiddenException('Fork inbox is disabled');
    }
    const expected = process.env.FORK_FACEBOOK_WEBHOOK_VERIFY_TOKEN;
    if (
      mode === 'subscribe' &&
      verifyFacebookWebhookVerifyToken(token, expected)
    ) {
      return challenge;
    }
    throw new ForbiddenException('Webhook verification failed');
  }

  @Post('/')
  @HttpCode(200)
  async receive(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-hub-signature-256') signature: string
  ) {
    if (!isForkInboxEnabled()) {
      throw new ForbiddenException('Fork inbox is disabled');
    }

    const secret = process.env.FACEBOOK_APP_SECRET || '';
    if (!secret) {
      this.logger.warn('Rejected Facebook webhook: FACEBOOK_APP_SECRET unset');
      throw new ForbiddenException('Webhook secret not configured');
    }

    const raw = req.rawBody;
    if (!raw || !verifyFacebookWebhookSignature(raw, signature, secret)) {
      this.logger.warn('Rejected Facebook webhook with invalid signature');
      throw new ForbiddenException('Invalid signature');
    }

    const body =
      typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    // Acknowledge only — UI polls Graph. Avoid storing PII here.
    const entries = body?.entry?.length || 0;
    this.logger.log(`Facebook webhook acknowledged (${entries} entries)`);
    return { ok: true };
  }
}
