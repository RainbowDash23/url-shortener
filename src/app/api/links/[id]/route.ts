import { NextResponse } from 'next/server';
import { errorResponse } from '@/lib/http';
import { removeLink } from '@/lib/links-service';
import { parsePositiveIntId } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(_request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const { id: rawId } = await context.params;
    const id = parsePositiveIntId(rawId);
    const deletedId = await removeLink(id);
    return NextResponse.json({ deletedId }, { status: 200 });
  } catch (error) {
    return errorResponse(error);
  }
}
