export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { ForkModerationComponent } from '@gitroom/frontend/components/fork/moderation/moderation.component';
import { isGeneralServerSide } from '@gitroom/helpers/utils/is.general.server.side';

export const metadata: Metadata = {
  title: `${isGeneralServerSide() ? 'Postiz' : 'Gitroom'} Moderation`,
  description: '',
};

export default async function Index() {
  // FORK: thin route page; UI lives under components/fork
  return <ForkModerationComponent />;
}
