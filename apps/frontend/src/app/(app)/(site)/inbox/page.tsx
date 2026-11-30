export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { ForkInboxComponent } from '@gitroom/frontend/components/fork/inbox/inbox.component';
import { isGeneralServerSide } from '@gitroom/helpers/utils/is.general.server.side';

export const metadata: Metadata = {
  title: `${isGeneralServerSide() ? 'Postiz' : 'Gitroom'} Inbox`,
  description: '',
};

export default async function Index() {
  // FORK: thin route page; UI lives under components/fork
  return <ForkInboxComponent />;
}
