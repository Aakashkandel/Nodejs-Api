import type { Response } from 'express';

/** Sends every success response in the same shape: `{ success: true, data, meta }`. */
export function sendSuccess(res: Response, statusCode: number, data: unknown, meta?: unknown) {
  res.status(statusCode).json({ success: true, data, meta });
}
