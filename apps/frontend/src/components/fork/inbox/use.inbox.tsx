'use client';

import { useCallback } from 'react';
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

export const useInboxConversations = (integrationId?: string) => {
  const fetch = useFetch();
  const load = useCallback(
    async (path: string) => {
      const res = await fetch(path);
      if (!res.ok) {
        throw new Error('Failed to load conversations');
      }
      return (await res.json()) as InboxConversation[];
    },
    [fetch]
  );

  return useSWR(
    integrationId ? `/fork/inbox/${integrationId}/conversations` : null,
    load,
    {
      refreshInterval: 8000,
      revalidateOnFocus: true,
    }
  );
};

export const useInboxMessages = (
  integrationId?: string,
  conversationId?: string
) => {
  const fetch = useFetch();
  const load = useCallback(
    async (path: string) => {
      const res = await fetch(path);
      if (!res.ok) {
        throw new Error('Failed to load messages');
      }
      return (await res.json()) as InboxMessage[];
    },
    [fetch]
  );

  return useSWR(
    integrationId && conversationId
      ? `/fork/inbox/${integrationId}/conversations/${conversationId}/messages`
      : null,
    load,
    {
      refreshInterval: 5000,
      revalidateOnFocus: true,
    }
  );
};
