import crypto from 'crypto';

let warnedJwtSecret = false;
let warnedRefreshSecret = false;

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production' && !warnedJwtSecret) {
      warnedJwtSecret = true;
      console.warn('⚠️ JWT_SECRET is not set in environment; using fallback secret. Set JWT_SECRET in production.');
    }
    return 'engravia-super-secret-jwt-key-2025-very-long-string';
  }
  return secret;
}

export function getJwtRefreshSecret(): string {
  const refreshSecret = process.env.JWT_REFRESH_SECRET;
  if (refreshSecret) {
    return refreshSecret;
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (jwtSecret) {
    if (process.env.NODE_ENV === 'production' && !warnedRefreshSecret) {
      warnedRefreshSecret = true;
      console.warn('⚠️ JWT_REFRESH_SECRET is not set; deriving refresh secret from JWT_SECRET.');
    }
    return crypto.createHmac('sha256', jwtSecret).update('engravia-refresh-token-key').digest('hex');
  }

  if (process.env.NODE_ENV === 'production' && !warnedRefreshSecret) {
    warnedRefreshSecret = true;
    console.warn('⚠️ JWT_REFRESH_SECRET is not set in environment; using fallback secret. Set JWT_REFRESH_SECRET in production.');
  }
  return 'engravia-refresh-secret-key-2025-different-string';
}
