import type { Response } from 'express';

/** Sends the standard success envelope: `{ success: true, data, meta? }`. */
export function sendSuccess(res: Response, statusCode: number, data: unknown, meta?: unknown) {
  res.status(statusCode).json({
    success: true,
    data,
    ...(meta === undefined ? {} : { meta }),
  });
}
