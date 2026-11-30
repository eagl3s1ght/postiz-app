'use client';

import { FC } from 'react';
import { ForkApiError } from '@gitroom/frontend/components/fork/inbox/use.inbox';

const FORK_SOURCE = 'https://github.com/eagl3s1ght/postiz-app';

export const ForkPermissionBanner: FC<{ error?: ForkApiError | null }> = ({
  error,
}) => {
  if (!error) {
    return null;
  }

  const code = error.forkCode;
  let title = error.message || 'Request failed';
  let hint = '';

  if (code === 'missing_inbox_permissions' || error.status === 403) {
    if (code === 'missing_inbox_permissions' || /permission/i.test(title)) {
      title = 'Missing inbox permissions — reconnect';
      hint =
        'Reconnect the Facebook Page under Calendar / channels and grant messaging and comment permissions.';
    } else if (code === 'reconnect_required') {
      title = 'Reconnect required';
      hint = 'The Facebook access token is invalid. Reconnect the Page.';
    }
  }

  if (code === 'reconnect_required') {
    title = 'Reconnect required';
    hint = 'The Facebook access token is invalid. Reconnect the Page.';
  }

  if (code === 'outside_24h_window') {
    title = 'Outside 24-hour messaging window';
    hint = 'The customer must send a message before the Page can reply.';
  }

  if (code === 'rate_limited' || error.status === 429) {
    title = 'Facebook rate limit';
    hint = 'Polling backed off automatically — wait a moment and try again.';
  }

  return (
    <div className="text-[13px] bg-newBgColorInner border border-newBorder rounded-[8px] px-[12px] py-[8px]">
      <div className="font-[600] text-red-400">{title}</div>
      {hint && <div className="text-newTextItemBlur mt-[2px]">{hint}</div>}
    </div>
  );
};

/** AGPL §13: visible link to corresponding source when fork features are on. */
export const ForkSourceLink: FC = () => (
  <div className="text-[11px] text-newTextItemBlur px-[4px]">
    Fork source:{' '}
    <a
      href={FORK_SOURCE}
      target="_blank"
      rel="noopener noreferrer"
      className="underline hover:text-newTableTextFocused"
    >
      {FORK_SOURCE}
    </a>
  </div>
);
