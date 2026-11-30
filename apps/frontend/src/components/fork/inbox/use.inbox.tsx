'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';

export type InboxConversation = {
  id: string;
  updatedTime?: string;
  snippet?: string;
  unreadCount?: number;
  participantName?: string;
  participantId?: string;
  participantPicture?: string;
};

export type InboxMessage = {
  id: string;
  message?: string;
  createdTime?: string;
  fromId?: string;
  fromName?: string;
  direction: 'incoming' | 'outgoing';
};

export type ForkApiError = {
  status?: number;
  forkCode?: string;
  message?: string;
};

const BASE_INTERVAL = 30_000;

export function useForkPollInterval() {
  const [interval, setIntervalMs] = useState(BASE_INTERVAL);
  const failures = useRef(0);

  const onSuccess = useCallback(() => {
    failures.current = 0;
    setIntervalMs(BASE_INTERVAL);
  }, []);

  const onError = useCallback((err: any) => {
    const status = err?.status;
    if (status === 429 || status === 502 || status === 503) {
      failures.current += 1;
    } else {
      failures.current = Math.min(failures.current + 1, 3);
    }
    setIntervalMs(
      Math.min(BASE_INTERVAL * Math.pow(2, Math.max(failures.current, 1)), 5 * 60_000)
    );
  }, []);

  return { refreshInterval: interval, onSuccess, onError };
}

export async function readForkError(res: Response): Promise<ForkApiError> {
  const body = await res.json().catch(() => ({}));
  return {
    status: res.status,
    forkCode:
      body?.forkCode ||
      (typeof body?.message === 'object' ? body?.message?.forkCode : undefined),
    message:
      typeof body?.message === 'string'
        ? body.message
        : body?.message?.message || res.statusText,
  };
}

export const useInboxConversations = (integrationId?: string) => {
  const fetch = useFetch();
  const poll = useForkPollInterval();
  const [items, setItems] = useState<InboxConversation[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(
    async (path: string) => {
      const res = await fetch(path);
      if (!res.ok) {
        throw await readForkError(res);
      }
      const page = await res.json();
      if (Array.isArray(page)) {
        return { data: page as InboxConversation[], nextCursor: undefined };
      }
      return page as { data: InboxConversation[]; nextCursor?: string };
    },
    [fetch]
  );

  const swr = useSWR(
    integrationId ? `/fork/inbox/${integrationId}/conversations` : null,
    load,
    {
      refreshInterval: poll.refreshInterval,
      refreshWhenHidden: false,
      revalidateOnFocus: true,
      onSuccess: (page) => {
        poll.onSuccess();
        setItems(page?.data || []);
        setNextCursor(page?.nextCursor);
      },
      onError: poll.onError,
    }
  );

  useEffect(() => {
    setItems([]);
    setNextCursor(undefined);
  }, [integrationId]);

  const loadMore = useCallback(async () => {
    if (!integrationId || !nextCursor || loadingMore) {
      return;
    }
    setLoadingMore(true);
    try {
      const page = await load(
        `/fork/inbox/${integrationId}/conversations?after=${encodeURIComponent(
          nextCursor
        )}`
      );
      setItems((prev) => {
        const ids = new Set(prev.map((c) => c.id));
        return [...prev, ...(page.data || []).filter((c) => !ids.has(c.id))];
      });
      setNextCursor(page.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  }, [integrationId, nextCursor, loadingMore, load]);

  return {
    ...swr,
    conversations: items,
    nextCursor,
    loadMore,
    loadingMore,
    error: swr.error as ForkApiError | undefined,
  };
};

export const useInboxMessages = (
  integrationId?: string,
  conversationId?: string
) => {
  const fetch = useFetch();
  const poll = useForkPollInterval();

  const load = useCallback(
    async (path: string) => {
      const res = await fetch(path);
      if (!res.ok) {
        throw await readForkError(res);
      }
      return (await res.json()) as InboxMessage[];
    },
    [fetch]
  );

  return useSWR(
    integrationId && conversationId
      ? `/fork/inbox/${integrationId}/conversations/${encodeURIComponent(
          conversationId
        )}/messages`
      : null,
    load,
    {
      refreshInterval: poll.refreshInterval,
      refreshWhenHidden: false,
      revalidateOnFocus: true,
      onSuccess: poll.onSuccess,
      onError: poll.onError,
    }
  );
};
