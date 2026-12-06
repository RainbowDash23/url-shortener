import { NextResponse } from 'next/server';
import { AppError } from '@/lib/errors';

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.field ? { field: error.field } : {}),
        },
      },
      { status: error.statusCode },
    );
  }

  console.error('[url-shortener] Unexpected server error:', error);
  return NextResponse.json(
    {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Ocurrió un error interno en el servidor.',
      },
    },
    { status: 500 },
  );
}
