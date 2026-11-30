import { createHmac, timingSafeEqual } from 'crypto';
import {
  assertCommentId,
  assertConversationId,
  assertPageId,
  assertPostId,
  assertPsid,
  encSeg,
} from '@gitroom/nestjs-libraries/fork/inbox/graph-ids';

/** Keep in sync with META_GRAPH_API_VERSION in facebook.provider.ts (avoid importing that module here). */
export const FORK_META_GRAPH_API_VERSION = 'v25.0';

export type GraphConversation = {
  id: string;
  updatedTime?: string;
  snippet?: string;
  unreadCount?: number;
  messageCount?: number;
  participantName?: string;
  participantId?: string;
  participantPicture?: string;
};

export type GraphMessage = {
  id: string;
  message?: string;
  createdTime?: string;
  fromId?: string;
  fromName?: string;
  direction: 'incoming' | 'outgoing';
};

export type GraphPostSummary = {
  id: string;
  message?: string;
  createdTime?: string;
  commentCount?: number;
  permalink?: string;
};

export type GraphComment = {
  id: string;
  message?: string;
  createdTime?: string;
  fromId?: string;
  fromName?: string;
  fromPicture?: string;
  isHidden?: boolean;
  likeCount?: number;
  commentCount?: number;
  parentId?: string;
  canHide?: boolean;
  canLike?: boolean;
  canRemove?: boolean;
  isLiked?: boolean;
};

export type GraphPage<T> = {
  data: T[];
  nextCursor?: string;
};

export class FacebookGraphError extends Error {
  constructor(
    message: string,
    public readonly code?: number,
    public readonly errorSubcode?: number,
    public readonly httpStatus?: number
  ) {
    super(message);
    this.name = 'FacebookGraphError';
  }
}

type FetchLike = typeof fetch;

export class FacebookGraphClient {
  readonly pageId: string;

  constructor(
    pageId: string,
    private readonly pageAccessToken: string,
    private readonly fetchImpl: FetchLike = fetch,
    private readonly apiVersion = FORK_META_GRAPH_API_VERSION
  ) {
    this.pageId = assertPageId(pageId);
  }

  private base(path: string) {
    const sep = path.includes('?') ? '&' : '?';
    return `https://graph.facebook.com/${this.apiVersion}${path}${sep}access_token=${encodeURIComponent(
      this.pageAccessToken
    )}`;
  }

  private async graph<T>(
    path: string,
    init?: RequestInit,
    label = 'graph'
  ): Promise<T> {
    const res = await this.fetchImpl(this.base(path), init);
    const body = await res.json().catch(() => ({}));
    if (!res.ok || (body as any)?.error) {
      const err = (body as any)?.error || {};
      const msg =
        err.message || `Facebook Graph ${label} failed (${res.status})`;
      // Never include tokens in thrown errors
      throw new FacebookGraphError(
        msg,
        typeof err.code === 'number' ? err.code : undefined,
        typeof err.error_subcode === 'number' ? err.error_subcode : undefined,
        res.status
      );
    }
    return body as T;
  }

  private mapConversation(c: any): GraphConversation {
    const other = (c.participants?.data || []).find(
      (p: any) => String(p.id) !== String(this.pageId)
    );
    return {
      id: c.id,
      updatedTime: c.updated_time,
      snippet: c.snippet,
      unreadCount: c.unread_count,
      messageCount: c.message_count,
      participantName: other?.name,
      participantId: other?.id,
      participantPicture: other?.picture?.data?.url,
    };
  }

  async listConversations(
    limit = 25,
    after?: string
  ): Promise<GraphPage<GraphConversation>> {
    const cursor = after
      ? `&after=${encodeURIComponent(after)}`
      : '';
    const data = await this.graph<{
      data?: any[];
      paging?: { cursors?: { after?: string }; next?: string };
    }>(
      `/${encSeg(this.pageId)}/conversations?platform=messenger&fields=id,updated_time,snippet,unread_count,message_count,participants{id,name,picture}&limit=${limit}${cursor}`,
      undefined,
      'listConversations'
    );
    return {
      data: (data.data || []).map((c) => this.mapConversation(c)),
      nextCursor: data.paging?.next
        ? data.paging?.cursors?.after
        : undefined,
    };
  }

  async listMessages(
    conversationId: string,
    limit = 100
  ): Promise<GraphMessage[]> {
    const id = assertConversationId(conversationId);
    const data = await this.graph<{ messages?: { data?: any[] } }>(
      `/${encSeg(id)}?fields=messages.limit(${limit}){id,message,created_time,from}`,
      undefined,
      'listMessages'
    );
    const rows = data.messages?.data || [];
    return rows
      .map((m) => {
        const fromId = m.from?.id ? String(m.from.id) : undefined;
        return {
          id: m.id,
          message: m.message,
          createdTime: m.created_time,
          fromId,
          fromName: m.from?.name,
          direction:
            fromId && fromId === String(this.pageId)
              ? ('outgoing' as const)
              : ('incoming' as const),
        };
      })
      .reverse();
  }

  async sendMessage(recipientPsid: string, text: string) {
    const psid = assertPsid(recipientPsid);
    return this.graph(
      `/${encSeg(this.pageId)}/messages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient: { id: psid },
          messaging_type: 'RESPONSE',
          message: { text },
        }),
      },
      'sendMessage'
    );
  }

  async listPosts(
    limit = 25,
    after?: string
  ): Promise<GraphPage<GraphPostSummary>> {
    const cursor = after
      ? `&after=${encodeURIComponent(after)}`
      : '';
    const data = await this.graph<{
      data?: any[];
      paging?: { cursors?: { after?: string }; next?: string };
    }>(
      `/${encSeg(this.pageId)}/posts?fields=id,message,created_time,permalink_url,comments.summary(true).limit(0)&limit=${limit}${cursor}`,
      undefined,
      'listPosts'
    );
    return {
      data: (data.data || []).map((p) => ({
        id: p.id,
        message: p.message,
        createdTime: p.created_time,
        commentCount: p.comments?.summary?.total_count,
        permalink: p.permalink_url,
      })),
      nextCursor: data.paging?.next
        ? data.paging?.cursors?.after
        : undefined,
    };
  }

  async listComments(
    postId: string,
    limit = 50,
    after?: string
  ): Promise<GraphPage<GraphComment>> {
    const id = assertPostId(this.pageId, postId);
    const cursor = after
      ? `&after=${encodeURIComponent(after)}`
      : '';
    const data = await this.graph<{
      data?: any[];
      paging?: { cursors?: { after?: string }; next?: string };
    }>(
      `/${encSeg(id)}/comments?fields=id,from,message,created_time,is_hidden,like_count,comment_count,parent,can_hide,can_like,can_remove,user_likes&limit=${limit}&filter=stream&order=reverse_chronological${cursor}`,
      undefined,
      'listComments'
    );
    return {
      data: (data.data || []).map((c) => this.mapComment(c)),
      nextCursor: data.paging?.next
        ? data.paging?.cursors?.after
        : undefined,
    };
  }

  private mapComment(c: any): GraphComment {
    return {
      id: c.id,
      message: c.message,
      createdTime: c.created_time,
      fromId: c.from?.id,
      fromName: c.from?.name,
      fromPicture: c.from?.picture?.data?.url,
      isHidden: !!c.is_hidden,
      likeCount: c.like_count,
      commentCount: c.comment_count,
      parentId: c.parent?.id,
      canHide: c.can_hide,
      canLike: c.can_like,
      canRemove: c.can_remove,
      isLiked: !!c.user_likes,
    };
  }

  async replyToComment(commentId: string, message: string) {
    const id = assertCommentId(commentId);
    return this.graph(
      `/${encSeg(id)}/comments`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      },
      'replyToComment'
    );
  }

  async setCommentHidden(commentId: string, hidden: boolean) {
    const id = assertCommentId(commentId);
    return this.graph(
      `/${encSeg(id)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_hidden: hidden }),
      },
      'setCommentHidden'
    );
  }

  async deleteComment(commentId: string) {
    const id = assertCommentId(commentId);
    return this.graph(`/${encSeg(id)}`, { method: 'DELETE' }, 'deleteComment');
  }

  async likeComment(commentId: string) {
    const id = assertCommentId(commentId);
    return this.graph(
      `/${encSeg(id)}/likes`,
      { method: 'POST' },
      'likeComment'
    );
  }

  async unlikeComment(commentId: string) {
    const id = assertCommentId(commentId);
    return this.graph(
      `/${encSeg(id)}/likes`,
      { method: 'DELETE' },
      'unlikeComment'
    );
  }

  async subscribeAppToPage() {
    return this.graph(
      `/${encSeg(this.pageId)}/subscribed_apps`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscribed_fields: [
            'messages',
            'messaging_postbacks',
            'message_deliveries',
            'message_reads',
            'feed',
          ],
        }),
      },
      'subscribeAppToPage'
    );
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) {
    // Compare against self to keep constant-ish work without leaking length via early return alone
    timingSafeEqual(ba, ba);
    return false;
  }
  return timingSafeEqual(ba, bb);
}

/** Validate Meta webhook X-Hub-Signature-256. Returns false if invalid. */
export function verifyFacebookWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  appSecret: string
): boolean {
  if (!appSecret || !signatureHeader) {
    return false;
  }
  const expected =
    'sha256=' +
    createHmac('sha256', appSecret).update(rawBody).digest('hex');
  try {
    return timingSafeStringEqual(expected, signatureHeader);
  } catch {
    return false;
  }
}

/** Timing-safe compare for the webhook verify token. */
export function verifyFacebookWebhookVerifyToken(
  provided: string | undefined,
  expected: string | undefined
): boolean {
  if (!provided || !expected) {
    return false;
  }
  try {
    return timingSafeStringEqual(provided, expected);
  } catch {
    return false;
  }
}
