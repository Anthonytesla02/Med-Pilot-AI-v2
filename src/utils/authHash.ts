import type { AuthSession } from '../types/medpilot';

export type AuthCallbackType =
  | 'signup'
  | 'recovery'
  | 'magiclink'
  | 'email'
  | 'invite'
  | 'unknown';

export interface ParsedAuthCallback {
  type: AuthCallbackType;
  rawType: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  session: AuthSession | null;
  error: {
    code: string | null;
    description: string;
  } | null;
}

export function normalizeAuthHashType(rawType?: string | null): AuthCallbackType {
  const normalized = (rawType || '').trim().toLowerCase();
  if (normalized === 'signup' || normalized === 'sign-up' || normalized === 'sign_up') {
    return 'signup';
  }
  if (normalized === 'recovery') {
    return 'recovery';
  }
  if (normalized === 'magiclink' || normalized === 'magic_link') {
    return 'magiclink';
  }
  if (normalized === 'email' || normalized === 'email_change') {
    return 'email';
  }
  if (normalized === 'invite') {
    return 'invite';
  }
  return 'unknown';
}

function extractParamFragment(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  const hashIdx = trimmed.indexOf('#');
  if (hashIdx !== -1) {
    return trimmed.slice(hashIdx + 1);
  }

  if (/^https?:\/\//i.test(trimmed)) {
    const queryIdx = trimmed.indexOf('?');
    if (queryIdx !== -1) {
      return trimmed.slice(queryIdx + 1);
    }
    return '';
  }

  return trimmed.replace(/^[?#]+/, '');
}

function formatCallbackErrorDescription(
  rawDescription: string | null,
  rawErrorCode: string | null,
  rawError: string | null,
): string {
  const cleaned = (rawDescription || '').replace(/\+/g, ' ').trim();
  if (rawErrorCode === 'otp_expired') {
    return cleaned
      ? `${cleaned}. Please request a new reset link or sign in with your password.`
      : 'Link is invalid or has expired. Request a new reset link or sign in with your password.';
  }
  if (cleaned) return cleaned;
  if (rawErrorCode) return `Authentication error (${rawErrorCode}). Please try again.`;
  if (rawError) return `Authentication failed (${rawError}). Please try again.`;
  return 'Authentication callback failed. Please try signing in again.';
}

export function parseAuthCallbackHash(
  rawInput: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): ParsedAuthCallback | null {
  const fragment = extractParamFragment(rawInput);
  if (!fragment) return null;

  const params = new URLSearchParams(fragment);
  const accessToken = params.get('access_token')?.trim() || null;
  const refreshToken = params.get('refresh_token')?.trim() || null;
  const rawType = params.get('type')?.trim() || null;
  const rawError = params.get('error')?.trim() || null;
  const rawErrorCode = params.get('error_code')?.trim() || null;
  const rawErrorDescription = params.get('error_description')?.trim() || null;

  const hasError = Boolean(rawError || rawErrorCode || rawErrorDescription);
  if (!accessToken && !hasError) {
    return null;
  }

  const parsedExpiresIn = Number(params.get('expires_in'));
  const expiresIn =
    Number.isFinite(parsedExpiresIn) && parsedExpiresIn > 0 ? Math.floor(parsedExpiresIn) : 3600;

  const parsedExpiresAt = Number(params.get('expires_at'));
  const expiresAt =
    Number.isFinite(parsedExpiresAt) && parsedExpiresAt > 0
      ? Math.floor(parsedExpiresAt)
      : nowSeconds + expiresIn;

  const session: AuthSession | null =
    accessToken && refreshToken
      ? {
          accessToken,
          refreshToken,
          expiresAt,
          expiresIn,
        }
      : null;

  return {
    type: normalizeAuthHashType(rawType),
    rawType,
    accessToken,
    refreshToken,
    session,
    error: hasError
      ? {
          code: rawErrorCode || rawError,
          description: formatCallbackErrorDescription(
            rawErrorDescription,
            rawErrorCode,
            rawError,
          ),
        }
      : null,
  };
}

export function buildConfirmationNoticeMessage(parsed: ParsedAuthCallback): string {
  if (parsed.error) {
    return parsed.error.description;
  }
  if (parsed.type === 'signup') {
    return 'Account ready. Sign in with your credentials to open your dashboard.';
  }
  if (parsed.type === 'email') {
    return 'Email address updated. Sign in to continue.';
  }
  return 'Account ready. Sign in to continue.';
}
