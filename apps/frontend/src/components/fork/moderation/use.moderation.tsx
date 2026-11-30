'use client';

import { useCallback, useEffect, useState } from 'react';
import useSWR from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import {
  ForkApiError,
  readForkError,
  useForkPollInterval,
} from '@gitroom/frontend/components/fork/inbox/use.inbox';

export type ModerationPost = {
  id: string;
  message?: string;
  createdTime?: string;
  commentCount?: number;
  permalink?: string;
};

export type ModerationComment = {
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

export const useModerationPosts = (integrationId?: string) => {
  const fetch = useFetch();
  const poll = useForkPollInterval();
  const [items, setItems] = useState<ModerationPost[]>([]);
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
        return { data: page as ModerationPost[], nextCursor: undefined };
      }
      return page as { data: ModerationPost[]; nextCursor?: string };
    },
    [fetch]
  );

  const swr = useSWR(
    integrationId ? `/fork/inbox/${integrationId}/posts` : null,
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
        `/fork/inbox/${integrationId}/posts?after=${encodeURIComponent(
          nextCursor
        )}`
      );
      setItems((prev) => {
        const ids = new Set(prev.map((p) => p.id));
        return [...prev, ...(page.data || []).filter((p) => !ids.has(p.id))];
      });
      setNextCursor(page.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  }, [integrationId, nextCursor, loadingMore, load]);

  return {
    ...swr,
    posts: items,
    nextCursor,
    loadMore,
    loadingMore,
    error: swr.error as ForkApiError | undefined,
  };
};

export const useModerationComments = (
  integrationId?: string,
  postId?: string
) => {
  const fetch = useFetch();
  const poll = useForkPollInterval();
  const [items, setItems] = useState<ModerationComment[]>([]);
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
        return { data: page as ModerationComment[], nextCursor: undefined };
      }
      return page as { data: ModerationComment[]; nextCursor?: string };
    },
    [fetch]
  );

  const swr = useSWR(
    integrationId && postId
      ? `/fork/inbox/${integrationId}/posts/${encodeURIComponent(
          postId
        )}/comments`
      : null,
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
  }, [integrationId, postId]);

  const loadMore = useCallback(async () => {
    if (!integrationId || !postId || !nextCursor || loadingMore) {
      return;
    }
    setLoadingMore(true);
    try {
      const page = await load(
        `/fork/inbox/${integrationId}/posts/${encodeURIComponent(
          postId
        )}/comments?after=${encodeURIComponent(nextCursor)}`
      );
      setItems((prev) => {
        const ids = new Set(prev.map((c) => c.id));
        return [...prev, ...(page.data || []).filter((c) => !ids.has(c.id))];
      });
      setNextCursor(page.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  }, [integrationId, postId, nextCursor, loadingMore, load]);

  return {
    ...swr,
    comments: items,
    nextCursor,
    loadMore,
    loadingMore,
    mutate: async () => {
      const result = await swr.mutate();
      return result;
    },
    error: swr.error as ForkApiError | undefined,
  };
};
