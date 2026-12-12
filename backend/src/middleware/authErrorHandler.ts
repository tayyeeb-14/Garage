import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { sendError } from '../utils/response.js';

export const authErrorHandler = (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) {
    return sendError(res, err.issues[0]?.message ?? 'Validation failed', 400);
  }

  if (err instanceof Error) {
    const duplicateKeyError = err as Error & { code?: number; keyPattern?: Record<string, unknown> };
    if (duplicateKeyError.code === 11000) {
      if (duplicateKeyError.keyPattern?.phoneNormalized) {
        return sendError(res, 'Phone number already registered', 409);
      }
      if (duplicateKeyError.keyPattern?.email) {
        return sendError(res, 'Email already registered', 409);
      }
      return sendError(res, 'Account already registered', 409);
    }
    if (err.message === 'Invalid credentials') {
      return sendError(res, 'Invalid credentials', 401);
    }
    if (err.message === 'Password login unavailable. Use OTP or set a password.') {
      return sendError(res, err.message, 403);
    }
    if (err.message === 'Invalid current password') {
      return sendError(res, err.message, 401);
    }
    if (err.message === 'Email already registered') {
      return sendError(res, 'Email already registered', 409);
    }
    if (err.message === 'Phone number already registered') {
      return sendError(res, 'Phone number already registered', 409);
    }
    if (err.message === 'Please wait before requesting another OTP') {
      return sendError(res, err.message, 429);
    }
    if (err.message === 'Maximum OTP attempts reached') {
      return sendError(res, err.message, 429);
    }
    if (err.message === 'OTP expired or invalid' || err.message === 'Invalid OTP') {
      return sendError(res, err.message, 401);
    }
    if (err.message === 'Unable to link existing account' || err.message === 'Invalid phone verification') {
      return sendError(res, err.message, 401);
    }
    if (err.message === 'OTP provider request failed' || err.message === 'OTP_WEBHOOK_URL is not configured') {
      return sendError(res, 'OTP delivery is temporarily unavailable', 502);
    }
    if (err.message === 'SKU already exists') {
      return sendError(res, 'SKU already exists', 409);
    }
    if (err.message === 'Service name already exists') {
      return sendError(res, 'Service name already exists', 409);
    }
    if (err.message === 'Invalid token type' || err.message === 'Invalid or expired token') {
      return sendError(res, err.message, 401);
    }
    return sendError(res, err.message, 400);
  }

  return sendError(res, 'Unexpected authentication error', 500);
};
