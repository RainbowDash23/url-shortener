import { cookies } from 'next/headers';
import { ShortenerWorkspace } from '@/components/ShortenerWorkspace/ShortenerWorkspace';
import { getLinksForOwner } from '@/lib/links-service';
import { OWNER_COOKIE_NAME, resolveOwnerIdFromCookieValue } from '@/lib/owner-session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const cookieStore = await cookies();
  const ownerId = resolveOwnerIdFromCookieValue(cookieStore.get(OWNER_COOKIE_NAME)?.value);
  const { links } = await getLinksForOwner(ownerId);
  return <ShortenerWorkspace initialLinks={links} />;
}
