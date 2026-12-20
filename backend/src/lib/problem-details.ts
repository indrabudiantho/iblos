import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { ZodError } from 'zod';
import { MakerCheckerError } from '../services/maker-checker.service.js';

export interface FieldValidationError {
  field: string;
  message: string;
  code?: string;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  code?: string;
  errors?: FieldValidationError[];
}

export class ProblemDetailsError extends Error {
  constructor(
    public readonly status: number,
    public readonly title: string,
    public readonly detail: string,
    public readonly code: string,
    public readonly type: string = `https://iblos.co.id/problems/${code.toLowerCase()}`,
    public readonly errors?: FieldValidationError[],
  ) {
    super(detail);
    this.name = 'ProblemDetailsError';
  }
}

function isPrismaKnownError(
  err: unknown,
): err is { code: string; meta?: { target?: unknown }; message: string } {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    typeof (err as { code: unknown }).code === 'string' &&
    (err as { code: string }).code.startsWith('P')
  );
}

export function problemDetailsErrorHandler(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  const instance = request.url;

  // 1. fastify-type-provider-zod schema validation errors
  if (hasZodFastifySchemaValidationErrors(error)) {
    const fieldErrors: FieldValidationError[] = error.validation.map((issue) => ({
      field: issue.instancePath.replace(/^\//, '').replace(/\//g, '.') || 'body',
      message: issue.message ?? 'Invalid value',
      code: issue.keyword,
    }));

    const payload: ProblemDetails = {
      type: 'https://iblos.co.id/problems/validation-error',
      title: 'Validation Failed',
      status: 400,
      detail: 'One or more request fields failed schema validation.',
      instance,
      code: 'VALIDATION_ERROR',
      errors: fieldErrors,
    };

    void reply.code(400).type('application/problem+json').send(payload);
    return;
  }

  // 2. Direct ZodError thrown inside services/controllers
  if (error instanceof ZodError) {
    const fieldErrors: FieldValidationError[] = error.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
      code: issue.code,
    }));

    const payload: ProblemDetails = {
      type: 'https://iblos.co.id/problems/validation-error',
      title: 'Validation Failed',
      status: 400,
      detail: 'One or more fields failed validation.',
      instance,
      code: 'VALIDATION_ERROR',
      errors: fieldErrors,
    };

    void reply.code(400).type('application/problem+json').send(payload);
    return;
  }

  // 3. Domain ProblemDetailsError
  if (error instanceof ProblemDetailsError) {
    const payload: ProblemDetails = {
      type: error.type,
      title: error.title,
      status: error.status,
      detail: error.detail,
      instance,
      code: error.code,
      ...(error.errors ? { errors: error.errors } : {}),
    };

    void reply.code(error.status).type('application/problem+json').send(payload);
    return;
  }

  // 4. Maker-Checker domain errors
  if (error instanceof MakerCheckerError) {
    const payload: ProblemDetails = {
      type: `https://iblos.co.id/problems/${error.code.toLowerCase()}`,
      title: 'Maker-Checker Policy Violation',
      status: error.statusCode,
      detail: error.message,
      instance,
      code: error.code,
    };

    void reply.code(error.statusCode).type('application/problem+json').send(payload);
    return;
  }

  // 5. Prisma known request errors
  if (isPrismaKnownError(error)) {
    if (error.code === 'P2002') {
      const target = Array.isArray(error.meta?.target)
        ? error.meta.target.join(', ')
        : 'unique field';
      const payload: ProblemDetails = {
        type: 'https://iblos.co.id/problems/conflict',
        title: 'Resource Conflict',
        status: 409,
        detail: `A record with the same ${target} already exists.`,
        instance,
        code: 'UNIQUE_CONSTRAINT_VIOLATION',
      };
      void reply.code(409).type('application/problem+json').send(payload);
      return;
    }

    if (error.code === 'P2025') {
      const payload: ProblemDetails = {
        type: 'https://iblos.co.id/problems/not-found',
        title: 'Resource Not Found',
        status: 404,
        detail: 'The requested record could not be found.',
        instance,
        code: 'NOT_FOUND',
      };
      void reply.code(404).type('application/problem+json').send(payload);
      return;
    }
  }

  // 6. Fallback 500 Internal Server Error
  request.log.error({ err: error }, 'Unhandled application error');
  const statusCode =
    'statusCode' in error && typeof error.statusCode === 'number' ? error.statusCode : 500;

  const payload: ProblemDetails = {
    type: 'https://iblos.co.id/problems/internal-error',
    title: statusCode >= 500 ? 'Internal Server Error' : 'Request Error',
    status: statusCode,
    detail: statusCode >= 500 ? 'An unexpected error occurred.' : error.message,
    instance,
    code: 'INTERNAL_ERROR',
  };

  void reply.code(statusCode).type('application/problem+json').send(payload);
}
