'use client';

import { useCallback, useMemo } from 'react';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';

export const useFacebookPages = () => {
  const { data, isLoading, mutate } = useIntegrationList();

  const pages = useMemo(
    () =>
      (data || []).filter(
        (i: any) => i.identifier === 'facebook' && !i.disabled
      ),
    [data]
  );

  const refresh = useCallback(() => mutate(), [mutate]);

  return { pages, isLoading, refresh };
};
