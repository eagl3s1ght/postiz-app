import {
  FacebookGraphClient,
  verifyFacebookWebhookSignature,
  verifyFacebookWebhookVerifyToken,
} from '@gitroom/nestjs-libraries/fork/inbox/facebook-graph.client';
import crypto from 'crypto';

describe('FacebookGraphClient', () => {
  const pageId = '1234567890';
  const token = 'page-token-secret';

  function mockFetch(payload: unknown, ok = true, status = 200) {
    return jest.fn(async () => ({
      ok,
      status,
      json: async () => payload,
    })) as unknown as typeof fetch;
  }

  it('lists conversations with platform=messenger and maps participant', async () => {
    const fetchImpl = mockFetch({
      data: [
        {
          id: 't_conv1',
          updated_time: '2026-01-01T00:00:00+0000',
          snippet: 'hello',
          unread_count: 2,
          message_count: 5,
          participants: {
            data: [
              { id: pageId, name: 'My Page' },
              {
                id: '999888777',
                name: 'Alex',
                picture: { data: { url: 'https://img/a' } },
              },
            ],
          },
        },
      ],
    });
    const client = new FacebookGraphClient(pageId, token, fetchImpl);
    const page = await client.listConversations();
    expect(page.data).toEqual([
      {
        id: 't_conv1',
        updatedTime: '2026-01-01T00:00:00+0000',
        snippet: 'hello',
        unreadCount: 2,
        messageCount: 5,
        participantName: 'Alex',
        participantId: '999888777',
        participantPicture: 'https://img/a',
      },
    ]);
    const url = String((fetchImpl as jest.Mock).mock.calls[0][0]);
    expect(url).toContain('platform=messenger');
    expect(url).toContain(encodeURIComponent(token));
  });

  it('lists messages and marks page-authored as outgoing', async () => {
    const fetchImpl = mockFetch({
      messages: {
        data: [
          {
            id: 'm2',
            message: 'reply',
            created_time: '2026-01-01T01:00:00+0000',
            from: { id: pageId, name: 'Page' },
          },
          {
            id: 'm1',
            message: 'hi',
            created_time: '2026-01-01T00:00:00+0000',
            from: { id: '999888777', name: 'Alex' },
          },
        ],
      },
    });
    const client = new FacebookGraphClient(pageId, token, fetchImpl);
    const rows = await client.listMessages('t_conv1');
    expect(rows.map((m) => m.direction)).toEqual(['incoming', 'outgoing']);
    expect(rows[0].message).toBe('hi');
  });

  it('sends a Messenger reply', async () => {
    const fetchImpl = mockFetch({ message_id: 'mid.1' });
    const client = new FacebookGraphClient(pageId, token, fetchImpl);
    await client.sendMessage('999888777', 'Thanks!');
    const [, init] = (fetchImpl as jest.Mock).mock.calls[0];
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      recipient: { id: '999888777' },
      messaging_type: 'RESPONSE',
      message: { text: 'Thanks!' },
    });
  });

  it('lists comments and maps moderation fields', async () => {
    const fetchImpl = mockFetch({
      data: [
        {
          id: '111_222',
          message: 'nice',
          created_time: '2026-01-02T00:00:00+0000',
          from: { id: 'u1', name: 'Sam' },
          is_hidden: false,
          like_count: 3,
          comment_count: 0,
          can_hide: true,
          can_like: true,
          can_remove: true,
          user_likes: false,
        },
      ],
      paging: { next: 'https://graph/...', cursors: { after: 'CUR' } },
    });
    const client = new FacebookGraphClient(pageId, token, fetchImpl);
    const page = await client.listComments(`${pageId}_99`);
    expect(page.data[0]).toMatchObject({
      id: '111_222',
      message: 'nice',
      fromName: 'Sam',
      canHide: true,
      isLiked: false,
    });
    expect(page.nextCursor).toBe('CUR');
  });

  it('hide / delete / like hit the expected methods', async () => {
    const fetchImpl = mockFetch({ success: true });
    const client = new FacebookGraphClient(pageId, token, fetchImpl);
    await client.setCommentHidden('111_222', true);
    await client.deleteComment('111_222');
    await client.likeComment('111_222');
    const methods = (fetchImpl as jest.Mock).mock.calls.map((c) => c[1]?.method);
    expect(methods).toEqual(['POST', 'DELETE', 'POST']);
  });

  it('throws FacebookGraphError without leaking the token', async () => {
    const fetchImpl = mockFetch(
      { error: { message: 'Invalid OAuth access token', code: 190 } },
      false,
      400
    );
    const client = new FacebookGraphClient(pageId, token, fetchImpl);
    await expect(client.listConversations()).rejects.toMatchObject({
      name: 'FacebookGraphError',
      code: 190,
    });
    try {
      await client.listConversations();
    } catch (e: any) {
      expect(String(e.message)).not.toContain(token);
    }
  });
});

describe('verifyFacebookWebhookSignature', () => {
  it('accepts a valid sha256 signature', () => {
    const secret = 'app-secret';
    const body = Buffer.from('{"object":"page"}');
    const sig =
      'sha256=' +
      crypto.createHmac('sha256', secret).update(body).digest('hex');
    expect(verifyFacebookWebhookSignature(body, sig, secret)).toBe(true);
  });

  it('rejects missing or wrong signatures', () => {
    const secret = 'app-secret';
    const body = Buffer.from('{"object":"page"}');
    expect(verifyFacebookWebhookSignature(body, undefined, secret)).toBe(
      false
    );
    expect(
      verifyFacebookWebhookSignature(body, 'sha256=deadbeef', secret)
    ).toBe(false);
  });
});

describe('verifyFacebookWebhookVerifyToken', () => {
  it('accepts matching tokens timing-safely', () => {
    expect(verifyFacebookWebhookVerifyToken('abc', 'abc')).toBe(true);
  });

  it('rejects mismatches and missing values', () => {
    expect(verifyFacebookWebhookVerifyToken('abc', 'xyz')).toBe(false);
    expect(verifyFacebookWebhookVerifyToken(undefined, 'abc')).toBe(false);
    expect(verifyFacebookWebhookVerifyToken('abc', undefined)).toBe(false);
  });
});
