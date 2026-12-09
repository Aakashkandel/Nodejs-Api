import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError, notFound } from '../utils/errors.js';

/** Any request that did not match a route ends here. */
export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(notFound('Route not found'));
};

/**
 * Central error handler. Every error in the app ends up here.
 * Known errors become a clear JSON response; unknown errors are logged and
 * returned as a generic 500, so internal details never reach the client.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const error = toAppError(err);

  if (!error) {
    req.log.error({ err }, 'Unhandled error');
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
    });
    return;
  }

  res.status(error.statusCode).json({
    success: false,
    error: { code: error.code, message: error.message, details: error.details },
  });
};

/** Turns the errors we know about into an AppError. Returns undefined for unexpected errors. */
function toAppError(err: unknown): AppError | undefined {
  if (err instanceof AppError) return err;

  // Invalid request data (thrown by `schema.parse(...)` in controllers).
  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', details);
  }

  // Errors from express.json(): body too large or not valid JSON.
  if (isBodyParserError(err)) {
    return err.type === 'entity.too.large'
      ? new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large')
      : new AppError(400, 'INVALID_REQUEST_BODY', 'Request body could not be parsed');
  }

  return undefined;
}

function isBodyParserError(err: unknown): err is { status: number; type: string } {
  if (typeof err !== 'object' || err === null) return false;
  if (!('status' in err) || !('type' in err)) return false;
  return typeof err.status === 'number' && err.status >= 400 && err.status < 500;
}
