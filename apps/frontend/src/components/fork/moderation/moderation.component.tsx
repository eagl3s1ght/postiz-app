'use client';

import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { useFacebookPages } from '@gitroom/frontend/components/fork/inbox/use.facebook.pages';
import {
  ModerationComment,
  ModerationPost,
  useModerationComments,
  useModerationPosts,
} from '@gitroom/frontend/components/fork/moderation/use.moderation';

export const ForkModerationComponent = () => {
  const { forkInboxEnabled } = useVariables();
  const fetch = useFetch();
  const { pages, isLoading: pagesLoading } = useFacebookPages();
  const [integrationId, setIntegrationId] = useState('');
  const [selectedPost, setSelectedPost] = useState<ModerationPost | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!integrationId && pages?.[0]?.id) {
      setIntegrationId(pages[0].id);
    }
  }, [pages, integrationId]);

  const {
    data: posts,
    isLoading: postsLoading,
    mutate: mutatePosts,
  } = useModerationPosts(integrationId || undefined);

  const {
    data: comments,
    isLoading: commentsLoading,
    mutate: mutateComments,
  } = useModerationComments(integrationId || undefined, selectedPost?.id);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await mutateComments();
    } catch (e: any) {
      setError(e?.message || 'Action failed');
    } finally {
      setBusy(null);
    }
  };

  const reply = (comment: ModerationComment) =>
    run(`reply-${comment.id}`, async () => {
      const message = (replyDrafts[comment.id] || '').trim();
      if (!message) {
        throw new Error('Reply text required');
      }
      const res = await fetch(
        `/fork/inbox/${integrationId}/comments/${comment.id}/reply`,
        {
          method: 'POST',
          body: JSON.stringify({ message }),
        }
      );
      if (!res.ok) {
        throw new Error('Reply failed');
      }
      setReplyDrafts((d) => ({ ...d, [comment.id]: '' }));
    });

  const setHidden = (comment: ModerationComment, hidden: boolean) =>
    run(`hide-${comment.id}`, async () => {
      const res = await fetch(
        `/fork/inbox/${integrationId}/comments/${comment.id}/visibility`,
        {
          method: 'PUT',
          body: JSON.stringify({ hidden }),
        }
      );
      if (!res.ok) {
        throw new Error(hidden ? 'Hide failed' : 'Unhide failed');
      }
    });

  const remove = (comment: ModerationComment) =>
    run(`del-${comment.id}`, async () => {
      const res = await fetch(
        `/fork/inbox/${integrationId}/comments/${comment.id}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        throw new Error('Delete failed');
      }
    });

  const like = (comment: ModerationComment, next: boolean) =>
    run(`like-${comment.id}`, async () => {
      const res = await fetch(
        `/fork/inbox/${integrationId}/comments/${comment.id}/like`,
        {
          method: 'POST',
          body: JSON.stringify({ like: next }),
        }
      );
      if (!res.ok) {
        throw new Error('Like failed');
      }
    });

  if (!forkInboxEnabled) {
    return (
      <div className="p-[20px] text-newTextItemBlur">
        Moderation is disabled. Set FORK_INBOX_ENABLED /
        NEXT_PUBLIC_FORK_INBOX_ENABLED.
      </div>
    );
  }

  if (pagesLoading) {
    return (
      <div className="p-[20px] text-newTextItemBlur">Loading pages…</div>
    );
  }

  if (!pages?.length) {
    return (
      <div className="p-[20px] flex flex-col gap-[8px]">
        <h1 className="text-[20px] font-[600]">Comment moderation</h1>
        <p className="text-newTextItemBlur">
          Connect a Facebook Page first, then reconnect to grant comment
          permissions.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-[70vh] gap-[12px] p-[16px]">
      <div className="flex flex-wrap items-center gap-[12px] justify-between">
        <h1 className="text-[20px] font-[600]">Comment moderation</h1>
        <div className="flex items-center gap-[8px]">
          <select
            className="bg-newBgColorInner border border-newBorder rounded-[8px] px-[10px] py-[6px] text-[14px]"
            value={integrationId}
            onChange={(e) => {
              setIntegrationId(e.target.value);
              setSelectedPost(null);
            }}
          >
            {pages.map((p: any) => (
              <option key={p.id} value={p.id}>
                {p.name || p.display || p.id}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => mutatePosts()}
            className="bg-newBtnSimple text-newBtnText rounded-[8px] px-[12px] py-[6px] text-[13px]"
          >
            Refresh posts
          </button>
        </div>
      </div>

      {error && (
        <div className="text-[13px] text-red-400 bg-newBgColorInner border border-newBorder rounded-[8px] px-[12px] py-[8px]">
          {error}
        </div>
      )}

      <div className="flex flex-1 min-h-0 border border-newBorder rounded-[12px] overflow-hidden bg-newBgColorInner">
        <div className="w-full max-w-[360px] border-r border-newBorder overflow-y-auto">
          {postsLoading && (
            <div className="p-[12px] text-newTextItemBlur text-[13px]">
              Loading posts…
            </div>
          )}
          {(posts || []).map((p) => (
            <button
              type="button"
              key={p.id}
              onClick={() => setSelectedPost(p)}
              className={`w-full text-left px-[12px] py-[10px] border-b border-newBorder hover:bg-newBoxHover ${
                selectedPost?.id === p.id ? 'bg-newBoxHover' : ''
              }`}
            >
              <div className="text-[13px] line-clamp-2">
                {p.message || '(no text)'}
              </div>
              <div className="text-[11px] text-newTextItemBlur mt-[4px] flex justify-between">
                <span>
                  {p.createdTime
                    ? dayjs(p.createdTime).format('MMM D, YYYY')
                    : ''}
                </span>
                <span>{p.commentCount ?? 0} comments</span>
              </div>
            </button>
          ))}
          {!postsLoading && (posts || []).length === 0 && (
            <div className="p-[12px] text-newTextItemBlur text-[13px]">
              No Page posts found.
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-[14px] flex flex-col gap-[12px]">
          {!selectedPost ? (
            <div className="m-auto text-newTextItemBlur text-[14px]">
              Select a post to moderate comments
            </div>
          ) : commentsLoading ? (
            <div className="text-newTextItemBlur text-[13px]">
              Loading comments…
            </div>
          ) : (comments || []).length === 0 ? (
            <div className="text-newTextItemBlur text-[13px]">
              No comments on this post.
            </div>
          ) : (
            (comments || []).map((c) => (
              <div
                key={c.id}
                className={`border border-newBorder rounded-[10px] p-[12px] flex flex-col gap-[8px] ${
                  c.isHidden ? 'opacity-60' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-[8px]">
                  <div>
                    <div className="text-[13px] font-[600]">
                      {c.fromName || 'User'}
                      {c.isHidden ? ' · hidden' : ''}
                      {c.parentId ? ' · reply' : ''}
                    </div>
                    <div className="text-[11px] text-newTextItemBlur">
                      {c.createdTime
                        ? dayjs(c.createdTime).format('MMM D, HH:mm')
                        : ''}
                      {typeof c.likeCount === 'number'
                        ? ` · ${c.likeCount} likes`
                        : ''}
                    </div>
                  </div>
                </div>
                <div className="text-[14px] whitespace-pre-wrap">
                  {c.message || '(empty)'}
                </div>
                <div className="flex flex-wrap gap-[6px]">
                  <button
                    type="button"
                    disabled={busy === `like-${c.id}`}
                    onClick={() => like(c, !c.isLiked)}
                    className="text-[12px] bg-newBtnSimple rounded-[6px] px-[8px] py-[4px]"
                  >
                    {c.isLiked ? 'Unlike' : 'Like'}
                  </button>
                  <button
                    type="button"
                    disabled={busy === `hide-${c.id}`}
                    onClick={() => setHidden(c, !c.isHidden)}
                    className="text-[12px] bg-newBtnSimple rounded-[6px] px-[8px] py-[4px]"
                  >
                    {c.isHidden ? 'Unhide' : 'Hide'}
                  </button>
                  <button
                    type="button"
                    disabled={busy === `del-${c.id}`}
                    onClick={() => remove(c)}
                    className="text-[12px] bg-newBtnSimple rounded-[6px] px-[8px] py-[4px]"
                  >
                    Delete
                  </button>
                </div>
                <div className="flex gap-[6px]">
                  <input
                    value={replyDrafts[c.id] || ''}
                    onChange={(e) =>
                      setReplyDrafts((d) => ({
                        ...d,
                        [c.id]: e.target.value,
                      }))
                    }
                    placeholder="Reply as Page…"
                    className="flex-1 bg-newBgColor border border-newBorder rounded-[8px] px-[10px] py-[6px] text-[13px]"
                  />
                  <button
                    type="button"
                    disabled={busy === `reply-${c.id}`}
                    onClick={() => reply(c)}
                    className="bg-newBtnPrimary text-white rounded-[8px] px-[12px] py-[6px] text-[13px] disabled:opacity-50"
                  >
                    Reply
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
