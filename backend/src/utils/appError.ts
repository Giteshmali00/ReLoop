export interface FieldErrorItem {
  field?: string;
  message: string;
}

export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly errors: FieldErrorItem[];
  public readonly extra?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    errors: FieldErrorItem[] = [],
    extra?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.extra = extra;
  }

  static badRequest(message: string, errors: FieldErrorItem[] = [], code = 'VALIDATION_ERROR') {
    return new AppError(400, code, message, errors);
  }

  static unauthorized(message = 'Authentication required. Please sign in to continue.', code = 'UNAUTHORIZED') {
    return new AppError(401, code, message);
  }

  static forbidden(message: string, code = 'FORBIDDEN', extra?: Record<string, unknown>) {
    return new AppError(403, code, message, [], extra);
  }

  static notFound(message = 'Resource not found.', code = 'NOT_FOUND') {
    return new AppError(404, code, message);
  }

  static conflict(message: string, code = 'CONFLICT') {
    return new AppError(409, code, message);
  }

  static tooManyRequests(message: string, code = 'RATE_LIMITED') {
    return new AppError(429, code, message);
  }
}
