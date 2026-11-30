import { BadRequestException } from '@nestjs/common';

/** Messenger conversation id: t_… or a pure numeric Graph id. */
export const CONVERSATION_ID_RE = /^(?:t_[A-Za-z0-9_-]+|\d+)$/;

/** Page post id must be `{pageId}_{numeric}`. */
export function postIdPattern(pageId: string): RegExp {
  const safe = String(pageId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${safe}_\\d+$`);
}

/** Comment id: `{userOrPageId}_{commentId}` numeric pair. */
export const COMMENT_ID_RE = /^\d+_\d+$/;

/** Messenger PSID is numeric. */
export const PSID_RE = /^\d+$/;

/** Facebook Page id is numeric. */
export const PAGE_ID_RE = /^\d+$/;

export function assertPageId(pageId: string): string {
  if (!PAGE_ID_RE.test(pageId)) {
    throw new BadRequestException('Invalid Facebook Page id');
  }
  return pageId;
}

export function assertConversationId(id: string): string {
  if (!CONVERSATION_ID_RE.test(id)) {
    throw new BadRequestException('Invalid conversation id');
  }
  return id;
}

export function assertPostId(pageId: string, postId: string): string {
  if (!postIdPattern(pageId).test(postId)) {
    throw new BadRequestException('Invalid post id');
  }
  return postId;
}

export function assertCommentId(id: string): string {
  if (!COMMENT_ID_RE.test(id)) {
    throw new BadRequestException('Invalid comment id');
  }
  return id;
}

export function assertPsid(id: string): string {
  if (!PSID_RE.test(id)) {
    throw new BadRequestException('Invalid recipient PSID');
  }
  return id;
}

/** Encode a single Graph path segment after validation. */
export function encSeg(id: string): string {
  return encodeURIComponent(id);
}
