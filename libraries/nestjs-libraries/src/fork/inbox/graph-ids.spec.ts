import { BadRequestException } from '@nestjs/common';
import {
  assertCommentId,
  assertConversationId,
  assertPostId,
  assertPsid,
  encSeg,
} from '@gitroom/nestjs-libraries/fork/inbox/graph-ids';
import { FacebookGraphClient } from '@gitroom/nestjs-libraries/fork/inbox/facebook-graph.client';

describe('Graph ID validation (injection guard)', () => {
  const pageId = '1234567890';

  it('accepts valid conversation / post / comment / psid', () => {
    expect(assertConversationId('t_abc-DEF_01')).toBe('t_abc-DEF_01');
    expect(assertConversationId('998877')).toBe('998877');
    expect(assertPostId(pageId, `${pageId}_42`)).toBe(`${pageId}_42`);
    expect(assertCommentId('111_222')).toBe('111_222');
    expect(assertPsid('555666777')).toBe('555666777');
  });

  it('rejects conversation path injection (expect 400)', () => {
    // Express would decode me%3Ffields%3Daccess_token%26a%3D → me?fields=access_token&a=
    expect(() => assertConversationId('me?fields=access_token&a=')).toThrow(
      BadRequestException
    );
    expect(() => assertConversationId('../me')).toThrow(BadRequestException);
    expect(() => assertConversationId('t_bad/../me')).toThrow(
      BadRequestException
    );
  });

  it('rejects post / comment / psid injection (expect 400)', () => {
    expect(() => assertPostId(pageId, 'me?fields=access_token')).toThrow(
      BadRequestException
    );
    expect(() => assertPostId(pageId, '999_1')).toThrow(BadRequestException);
    expect(() => assertCommentId('me_fields')).toThrow(BadRequestException);
    expect(() => assertCommentId('1_2_3')).toThrow(BadRequestException);
    expect(() => assertPsid('not-a-number')).toThrow(BadRequestException);
    expect(() => assertPsid('1;drop')).toThrow(BadRequestException);
  });

  it('encodes path segments after validation', () => {
    expect(encSeg('t_abc')).toBe('t_abc');
    expect(encSeg('123_456')).toBe('123_456');
  });

  it('client refuses injected conversation ids before fetch', async () => {
    const fetchImpl = jest.fn();
    const client = new FacebookGraphClient(pageId, 'token', fetchImpl as any);
    await expect(
      client.listMessages('me?fields=access_token&a=')
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('client refuses injected comment ids before fetch', async () => {
    const fetchImpl = jest.fn();
    const client = new FacebookGraphClient(pageId, 'token', fetchImpl as any);
    await expect(client.deleteComment('me?fields=x')).rejects.toBeInstanceOf(
      BadRequestException
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('client encodes validated segments in the Graph URL', async () => {
    const fetchImpl = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ messages: { data: [] } }),
    }));
    const client = new FacebookGraphClient(pageId, 'token', fetchImpl as any);
    await client.listMessages('t_safe_id');
    const url = String((fetchImpl as jest.Mock).mock.calls[0][0]);
    expect(url).toContain(`/t_safe_id?`);
    expect(url).not.toMatch(/\?fields=.*\?/);
  });
});
