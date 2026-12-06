import { ShortenerWorkspace } from '@/components/ShortenerWorkspace/ShortenerWorkspace';
import { getAllLinks } from '@/lib/links-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default function HomePage() {
  const { links } = getAllLinks();
  return <ShortenerWorkspace initialLinks={links} />;
}
