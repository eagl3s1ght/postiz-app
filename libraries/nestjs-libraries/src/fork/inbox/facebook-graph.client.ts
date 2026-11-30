import { createHmac, timingSafeEqual } from 'crypto';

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

type FetchLike = typeof fetch;

export class FacebookGraphClient {
  constructor(
    private readonly pageId: string,
    private readonly pageAccessToken: string,
    private readonly fetchImpl: FetchLike = fetch,
    private readonly apiVersion = FORK_META_GRAPH_API_VERSION
  ) {}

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
      const msg =
        (body as any)?.error?.message ||
        `Facebook Graph ${label} failed (${res.status})`;
      // Never include tokens in thrown errors
      throw new Error(msg);
    }
    return body as T;
  }

  async listConversations(limit = 50): Promise<GraphConversation[]> {
    const data = await this.graph<{ data?: any[] }>(
      `/${this.pageId}/conversations?fields=id,updated_time,snippet,unread_count,message_count,participants{id,name,picture}&limit=${limit}`,
      undefined,
      'listConversations'
    );
    return (data.data || []).map((c) => {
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
      } satisfies GraphConversation;
    });
  }

  async listMessages(
    conversationId: string,
    limit = 100
  ): Promise<GraphMessage[]> {
    const data = await this.graph<{ messages?: { data?: any[] } }>(
      `/${conversationId}?fields=messages.limit(${limit}){id,message,created_time,from}`,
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
    return this.graph(
      `/${this.pageId}/messages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient: { id: recipientPsid },
          messaging_type: 'RESPONSE',
          message: { text },
        }),
      },
      'sendMessage'
    );
  }

  async listPosts(limit = 25): Promise<GraphPostSummary[]> {
    const data = await this.graph<{ data?: any[] }>(
      `/${this.pageId}/posts?fields=id,message,created_time,permalink_url,comments.summary(true).limit(0)&limit=${limit}`,
      undefined,
      'listPosts'
    );
    return (data.data || []).map((p) => ({
      id: p.id,
      message: p.message,
      createdTime: p.created_time,
      commentCount: p.comments?.summary?.total_count,
      permalink: p.permalink_url,
    }));
  }

  async listComments(postId: string, limit = 100): Promise<GraphComment[]> {
    const data = await this.graph<{ data?: any[] }>(
      `/${postId}/comments?fields=id,from,message,created_time,is_hidden,like_count,comment_count,parent,can_hide,can_like,can_remove,user_likes&limit=${limit}&filter=stream&order=reverse_chronological`,
      undefined,
      'listComments'
    );
    return (data.data || []).map((c) => this.mapComment(c));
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
    return this.graph(
      `/${commentId}/comments`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      },
      'replyToComment'
    );
  }

  async setCommentHidden(commentId: string, hidden: boolean) {
    return this.graph(
      `/${commentId}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_hidden: hidden }),
      },
      'setCommentHidden'
    );
  }

  async deleteComment(commentId: string) {
    return this.graph(
      `/${commentId}`,
      { method: 'DELETE' },
      'deleteComment'
    );
  }

  async likeComment(commentId: string) {
    return this.graph(
      `/${commentId}/likes`,
      { method: 'POST' },
      'likeComment'
    );
  }

  async unlikeComment(commentId: string) {
    return this.graph(
      `/${commentId}/likes`,
      { method: 'DELETE' },
      'unlikeComment'
    );
  }

  async subscribeAppToPage() {
    return this.graph(
      `/${this.pageId}/subscribed_apps`,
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
    const a = Buffer.from(expected);
    const b = Buffer.from(signatureHeader);
    if (a.length !== b.length) {
      return false;
    }
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
