import { NextResponse } from 'next/server';
import { errorResponse } from '@/lib/http';
import { removeLinkForOwner } from '@/lib/links-service';
import { isSameOriginRequest, resolveOwnerIdFromCookieHeader } from '@/lib/owner-session';
import { parsePositiveIntId } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(request: Request, context: RouteContext): Promise<NextResponse> {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      {
        error: {
          code: 'FORBIDDEN_ORIGIN',
          message: 'Origen no autorizado para esta operación.',
        },
      },
      { status: 403 },
    );
  }

  try {
    const { id: rawId } = await context.params;
    const id = parsePositiveIntId(rawId);
    const ownerId = resolveOwnerIdFromCookieHeader(request.headers.get('cookie'));
    const deletedId = await removeLinkForOwner(id, ownerId);
    return NextResponse.json(
      { deletedId },
      {
        status: 200,
        headers: {
          'Cache-Control': 'private, no-store',
          Vary: 'Cookie',
        },
      },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
