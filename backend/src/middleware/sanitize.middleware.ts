import { Request, Response, NextFunction } from 'express';

/**
 * Recursively strips MongoDB operator keys (starting with `$` or containing `.`)
 * from plain objects/arrays in place, compatible with Express 5 read-only req.query.
 */
function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      value[i] = sanitizeValue(value[i]);
    }
    return value;
  }

  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    for (const key of Object.keys(obj)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete obj[key];
      } else {
        obj[key] = sanitizeValue(obj[key]);
      }
    }
  }

  return value;
}

export const sanitizeRequest = (req: Request, _res: Response, next: NextFunction) => {
  if (req.body) sanitizeValue(req.body);
  if (req.params) sanitizeValue(req.params);
  if (req.query) sanitizeValue(req.query);
  next();
};
