import { ShortenerWorkspace } from '@/components/ShortenerWorkspace/ShortenerWorkspace';
import { getAllLinks } from '@/lib/links-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const { links } = await getAllLinks();
  return <ShortenerWorkspace initialLinks={links} />;
}
