jest.mock(
  '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service',
  () => ({
    IntegrationService: class IntegrationService {},
  })
);

import { ForkInboxService } from '@gitroom/nestjs-libraries/fork/inbox/fork-inbox.service';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('ForkInboxService guards', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
    jest.restoreAllMocks();
  });

  function build(integration: any) {
    const integrationService = {
      getIntegrationById: jest.fn(async () => integration),
    };
    return {
      service: new ForkInboxService(integrationService as any),
      integrationService,
    };
  }

  it('refuses when FORK_INBOX_ENABLED is off', async () => {
    process.env.FORK_INBOX_ENABLED = 'false';
    const { service } = build({
      id: 'i1',
      providerIdentifier: 'facebook',
      token: 't',
      internalId: 'p1',
    });
    await expect(service.listConversations('org1', 'i1')).rejects.toBeInstanceOf(
      ForbiddenException
    );
  });

  it('enforces org-scoped integration lookup', async () => {
    process.env.FORK_INBOX_ENABLED = 'true';
    const { service, integrationService } = build(null);
    await expect(service.listConversations('org1', 'i1')).rejects.toBeInstanceOf(
      NotFoundException
    );
    expect(integrationService.getIntegrationById).toHaveBeenCalledWith(
      'org1',
      'i1'
    );
  });

  it('rejects non-facebook integrations', async () => {
    process.env.FORK_INBOX_ENABLED = 'true';
    const { service } = build({
      id: 'i1',
      providerIdentifier: 'x',
      token: 't',
      internalId: 'p1',
    });
    await expect(service.listConversations('org1', 'i1')).rejects.toThrow(
      /Facebook Page/
    );
  });
});
