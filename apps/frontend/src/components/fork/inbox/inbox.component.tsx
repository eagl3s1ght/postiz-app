'use client';

import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { useFacebookPages } from '@gitroom/frontend/components/fork/inbox/use.facebook.pages';
import {
  ForkApiError,
  InboxConversation,
  readForkError,
  useInboxConversations,
  useInboxMessages,
} from '@gitroom/frontend/components/fork/inbox/use.inbox';
import {
  ForkPermissionBanner,
  ForkSourceLink,
} from '@gitroom/frontend/components/fork/fork-status';

export const ForkInboxComponent = () => {
  const { forkInboxEnabled } = useVariables();
  const fetch = useFetch();
  const { pages, isLoading: pagesLoading } = useFacebookPages();
  const [integrationId, setIntegrationId] = useState<string>('');
  const [selected, setSelected] = useState<InboxConversation | null>(null);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [actionError, setActionError] = useState<ForkApiError | null>(null);

  useEffect(() => {
    if (!integrationId && pages?.[0]?.id) {
      setIntegrationId(pages[0].id);
    }
  }, [pages, integrationId]);

  const {
    conversations,
    isLoading: convLoading,
    mutate: mutateConv,
    loadMore,
    loadingMore,
    nextCursor,
    error: convError,
  } = useInboxConversations(integrationId || undefined);

  const {
    data: messages,
    isLoading: msgLoading,
    mutate: mutateMsg,
    error: msgError,
  } = useInboxMessages(integrationId || undefined, selected?.id);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return conversations || [];
    }
    return (conversations || []).filter((c) => {
      const hay = `${c.participantName || ''} ${c.snippet || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [conversations, query]);

  const bannerError = actionError || convError || (msgError as ForkApiError);

  const send = async () => {
    if (!selected || !integrationId || !draft.trim()) {
      return;
    }
    setSending(true);
    setActionError(null);
    try {
      const res = await fetch(
        `/fork/inbox/${integrationId}/conversations/${encodeURIComponent(
          selected.id
        )}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            message: draft.trim(),
            recipientPsid: selected.participantId,
          }),
        }
      );
      if (!res.ok) {
        throw await readForkError(res);
      }
      setDraft('');
      await Promise.all([mutateMsg(), mutateConv()]);
    } catch (e: any) {
      setActionError(e);
    } finally {
      setSending(false);
    }
  };

  const subscribe = async () => {
    if (!integrationId) {
      return;
    }
    setActionError(null);
    try {
      const res = await fetch(`/fork/inbox/${integrationId}/subscribe`, {
        method: 'POST',
      });
      if (!res.ok) {
        throw await readForkError(res);
      }
    } catch (e: any) {
      setActionError(e);
    }
  };

  if (!forkInboxEnabled) {
    return (
      <div className="p-[20px] text-newTextItemBlur">
        Inbox is disabled. Set FORK_INBOX_ENABLED / NEXT_PUBLIC_FORK_INBOX_ENABLED.
      </div>
    );
  }

  if (pagesLoading) {
    return <div className="p-[20px] text-newTextItemBlur">Loading pages…</div>;
  }

  if (!pages?.length) {
    return (
      <div className="p-[20px] flex flex-col gap-[8px]">
        <h1 className="text-[20px] font-[600]">Inbox</h1>
        <p className="text-newTextItemBlur">
          Connect a Facebook Page under Calendar / channels, then reconnect so
          messaging permissions are granted.
        </p>
        <ForkSourceLink />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-[70vh] gap-[12px] p-[16px]">
      <div className="flex flex-wrap items-center gap-[12px] justify-between">
        <h1 className="text-[20px] font-[600]">Inbox</h1>
        <div className="flex items-center gap-[8px]">
          <select
            className="bg-newBgColorInner border border-newBorder rounded-[8px] px-[10px] py-[6px] text-[14px]"
            value={integrationId}
            onChange={(e) => {
              setIntegrationId(e.target.value);
              setSelected(null);
              setActionError(null);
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
            onClick={subscribe}
            className="bg-newBtnSimple text-newBtnText rounded-[8px] px-[12px] py-[6px] text-[13px]"
          >
            Subscribe webhooks
          </button>
        </div>
      </div>

      <ForkPermissionBanner error={bannerError} />
      <ForkSourceLink />

      <div className="flex flex-1 min-h-0 border border-newBorder rounded-[12px] overflow-hidden bg-newBgColorInner">
        <div className="w-full max-w-[340px] border-r border-newBorder flex flex-col">
          <div className="p-[10px] border-b border-newBorder">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search conversations"
              className="w-full bg-newBgColor border border-newBorder rounded-[8px] px-[10px] py-[6px] text-[13px]"
            />
          </div>
          <div className="flex-1 overflow-y-auto">
            {convLoading && !conversations.length && (
              <div className="p-[12px] text-newTextItemBlur text-[13px]">
                Loading…
              </div>
            )}
            {!convLoading && filtered.length === 0 && (
              <div className="p-[12px] text-newTextItemBlur text-[13px]">
                No conversations yet.
              </div>
            )}
            {filtered.map((c) => (
              <button
                type="button"
                key={c.id}
                onClick={() => setSelected(c)}
                className={`w-full text-left px-[12px] py-[10px] border-b border-newBorder hover:bg-newBoxHover ${
                  selected?.id === c.id ? 'bg-newBoxHover' : ''
                }`}
              >
                <div className="flex items-center gap-[10px]">
                  {c.participantPicture ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={c.participantPicture}
                      alt=""
                      className="w-[32px] h-[32px] rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-[32px] h-[32px] rounded-full bg-newBtnSimple" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-[8px]">
                      <span className="text-[13px] font-[600] truncate">
                        {c.participantName || 'Unknown'}
                      </span>
                      {!!c.unreadCount && (
                        <span className="text-[11px] text-newTableTextFocused">
                          {c.unreadCount}
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] text-newTextItemBlur truncate">
                      {c.snippet || '—'}
                    </div>
                  </div>
                </div>
              </button>
            ))}
            {!!nextCursor && (
              <button
                type="button"
                disabled={loadingMore}
                onClick={loadMore}
                className="w-full text-[12px] py-[10px] text-newTextItemBlur hover:text-newTableTextFocused"
              >
                {loadingMore ? 'Loading…' : 'Load more'}
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 flex flex-col min-w-0">
          {!selected ? (
            <div className="m-auto text-newTextItemBlur text-[14px]">
              Select a conversation
            </div>
          ) : (
            <>
              <div className="px-[14px] py-[10px] border-b border-newBorder font-[600] text-[14px]">
                {selected.participantName || 'Conversation'}
              </div>
              <div className="flex-1 overflow-y-auto p-[14px] flex flex-col gap-[10px]">
                {msgLoading && (
                  <div className="text-newTextItemBlur text-[13px]">
                    Loading messages…
                  </div>
                )}
                {(messages || []).map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[75%] rounded-[10px] px-[12px] py-[8px] text-[13px] ${
                      m.direction === 'outgoing'
                        ? 'self-end bg-newBtnPrimary text-white'
                        : 'self-start bg-newBgColor border border-newBorder'
                    }`}
                  >
                    <div>{m.message || '(attachment)'}</div>
                    <div className="text-[11px] opacity-70 mt-[4px]">
                      {m.createdTime
                        ? dayjs(m.createdTime).format('MMM D, HH:mm')
                        : ''}
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-[12px] border-t border-newBorder flex gap-[8px]">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  placeholder="Write a reply…"
                  className="flex-1 bg-newBgColor border border-newBorder rounded-[8px] px-[12px] py-[8px] text-[13px]"
                />
                <button
                  type="button"
                  disabled={sending || !draft.trim()}
                  onClick={send}
                  className="bg-newBtnPrimary text-white rounded-[8px] px-[16px] py-[8px] text-[13px] disabled:opacity-50"
                >
                  {sending ? 'Sending…' : 'Send'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
