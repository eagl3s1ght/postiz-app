'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';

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
  const load = useCallback(
    async (path: string) => {
      const res = await fetch(path);
      if (!res.ok) {
        throw new Error('Failed to load posts');
      }
      return (await res.json()) as ModerationPost[];
    },
    [fetch]
  );

  return useSWR(
    integrationId ? `/fork/inbox/${integrationId}/posts` : null,
    load,
    { revalidateOnFocus: true }
  );
};

export const useModerationComments = (
  integrationId?: string,
  postId?: string
) => {
  const fetch = useFetch();
  const load = useCallback(
    async (path: string) => {
      const res = await fetch(path);
      if (!res.ok) {
        throw new Error('Failed to load comments');
      }
      return (await res.json()) as ModerationComment[];
    },
    [fetch]
  );

  return useSWR(
    integrationId && postId
      ? `/fork/inbox/${integrationId}/posts/${postId}/comments`
      : null,
    load,
    { refreshInterval: 15000, revalidateOnFocus: true }
  );
};
