import { NextResponse } from 'next/server';
import { errorResponse } from '@/lib/http';
import { createShortLink, getLinksForOwner } from '@/lib/links-service';
import {
  buildOwnerSetCookieHeader,
  generateOwnerToken,
  hashOwnerToken,
  isSameOriginRequest,
  isSecureRequest,
  readOwnerTokenFromCookieHeader,
  resolveOwnerIdFromCookieHeader,
} from '@/lib/owner-session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const ownerId = resolveOwnerIdFromCookieHeader(request.headers.get('cookie'));
    const data = await getLinksForOwner(ownerId);
    return NextResponse.json(data, {
      status: 200,
      headers: {
        'Cache-Control': 'private, no-store',
        Vary: 'Cookie',
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_JSON',
          message: 'El cuerpo de la petición debe ser JSON válido.',
        },
      },
      { status: 400 },
    );
  }

  try {
    const existingToken = readOwnerTokenFromCookieHeader(request.headers.get('cookie'));
    const token = existingToken ?? generateOwnerToken();
    const ownerId = hashOwnerToken(token);

    const link = await createShortLink(body, ownerId);
    const headers: Record<string, string> = {
      'Cache-Control': 'private, no-store',
      Vary: 'Cookie',
    };

    if (!existingToken) {
      headers['Set-Cookie'] = buildOwnerSetCookieHeader(token, isSecureRequest(request));
    }

    return NextResponse.json({ link }, { status: 201, headers });
  } catch (error) {
    return errorResponse(error);
  }
}
