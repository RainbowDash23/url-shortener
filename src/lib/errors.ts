export class AppError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly field?: string;

  constructor(message: string, code: string, statusCode: number, field?: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.statusCode = statusCode;
    this.field = field;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, field?: string) {
    super(message, 'VALIDATION_ERROR', 422, field);
  }
}

export class SlugConflictError extends AppError {
  constructor(slug: string) {
    super(
      `El alias "/${slug}" ya está en uso. Elige otro distinto.`,
      'SLUG_CONFLICT',
      409,
      'customSlug',
    );
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'El enlace solicitado no existe.') {
    super(message, 'NOT_FOUND', 404);
  }
}
