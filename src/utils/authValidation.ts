import { SCHOOL_OPTIONS, type PublicRole } from '../types/medpilot.ts';

export const ALLOWED_PUBLIC_ROLES: ReadonlyArray<{ value: PublicRole; label: string; description: string }> = [
  { value: 'student', label: 'Student', description: 'Pharmacy or medical trainee' },
  { value: 'teacher', label: 'Teacher', description: 'Lecturer, preceptor, or clinical tutor' },
  { value: 'worker_intern', label: 'Worker/Intern', description: 'Practicing pharmacist, house officer, or intern' },
];

export interface SignInInput {
  email: string;
  password: string;
}

export interface SignUpInput {
  fullName: string;
  role: string;
  email: string;
  password: string;
  school: string;
  customSchool?: string;
}

export interface ValidationErrors {
  fullName?: string;
  role?: string;
  email?: string;
  password?: string;
  school?: string;
  customSchool?: string;
}

export interface PasswordHint {
  id: string;
  label: string;
  met: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function evaluatePasswordHints(password: string): PasswordHint[] {
  return [
    { id: 'length', label: 'At least 8 characters', met: password.length >= 8 },
    { id: 'letter', label: 'Contains a letter', met: /[A-Za-z]/.test(password) },
    { id: 'number', label: 'Contains a number', met: /\d/.test(password) },
  ];
}

export function isAllowedPublicRole(role: string): role is PublicRole {
  return role === 'student' || role === 'teacher' || role === 'worker_intern';
}

export function validateSignIn(input: SignInInput): { valid: boolean; errors: ValidationErrors } {
  const errors: ValidationErrors = {};
  const email = input.email.trim();

  if (!email) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!input.password) {
    errors.password = 'Password is required.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateSignUp(input: SignUpInput): { valid: boolean; errors: ValidationErrors } {
  const errors: ValidationErrors = {};

  const fullName = input.fullName.trim();
  if (!fullName) {
    errors.fullName = 'Full name is required.';
  } else if (fullName.length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  }

  if (!isAllowedPublicRole(input.role)) {
    errors.role = 'Select a valid public role (Student, Teacher, or Worker/Intern).';
  }

  const email = input.email.trim();
  if (!email) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = 'Enter a valid email address.';
  }

  const hints = evaluatePasswordHints(input.password);
  const unmet = hints.filter((hint) => !hint.met);
  if (!input.password) {
    errors.password = 'Password is required.';
  } else if (unmet.length > 0) {
    errors.password = `Password requirement missing: ${unmet[0].label.toLowerCase()}.`;
  }

  const isKnownSchool = (SCHOOL_OPTIONS as readonly string[]).includes(input.school);
  if (!isKnownSchool) {
    errors.school = 'Select an institution from the list.';
  }

  if (input.school === 'Other') {
    const custom = (input.customSchool ?? '').trim();
    if (!custom) {
      errors.customSchool = 'Enter your institution name.';
    } else if (custom.length < 2) {
      errors.customSchool = 'Institution name must be at least 2 characters.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function resolveEffectiveSchool(school: string, customSchool?: string): string {
  if (school === 'Other') {
    return (customSchool ?? '').trim();
  }
  return school;
}

export function resolvePostAuthDestination(
  profile: { isAdmin?: boolean } | null | undefined,
  fromPath?: string | null,
): string {
  if (fromPath && fromPath !== '/auth') {
    return fromPath;
  }
  return profile?.isAdmin ? '/admin' : '/chat';
}

export function isUpstreamEmailConfirmationError(
  status: number,
  errorObj?: { code?: unknown; message?: unknown } | null,
): boolean {
  const code = typeof errorObj?.code === 'string' ? errorObj.code : '';
  const message = typeof errorObj?.message === 'string' ? errorObj.message : '';
  if (/email_not_confirmed|email.*not.*confirmed|confirm.*email|verification/i.test(`${code} ${message}`)) {
    return true;
  }
  return status === 403 && /confirm|email/i.test(message);
}

export interface DirectSignUpSessionShape {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  expiresIn?: number;
  [key: string]: unknown;
}

export type DirectSignUpOutcome<TSession extends DirectSignUpSessionShape> =
  | {
      ok: true;
      userId: string;
      session: TSession;
      emailConfirmationRequired: false;
    }
  | {
      ok: false;
      status: number;
      code: string;
      message: string;
    };

export function resolveDirectSignUpOutcome<TSession extends DirectSignUpSessionShape>(params: {
  userId?: string | null;
  signUpSession?: TSession | null;
  fallbackSignInOk?: boolean;
  fallbackSignInStatus?: number;
  fallbackSignInSession?: TSession | null;
  fallbackSignInError?: { code?: unknown; message?: unknown } | null;
}): DirectSignUpOutcome<TSession> {
  const userId = typeof params.userId === 'string' ? params.userId.trim() : '';

  if (params.signUpSession?.accessToken) {
    return {
      ok: true,
      userId,
      session: params.signUpSession,
      emailConfirmationRequired: false,
    };
  }

  if (params.fallbackSignInOk && params.fallbackSignInSession?.accessToken) {
    return {
      ok: true,
      userId,
      session: params.fallbackSignInSession,
      emailConfirmationRequired: false,
    };
  }

  if (
    isUpstreamEmailConfirmationError(
      params.fallbackSignInStatus ?? 0,
      params.fallbackSignInError,
    )
  ) {
    return {
      ok: false,
      status: 403,
      code: 'EMAIL_CONFIRMATION_ENABLED_UPSTREAM',
      message:
        'Account created, but the external Med Pilot Cloud backend still has email confirmation enabled before sign-in. Disable "Confirm email" in your Lovable Cloud Auth settings for instant dashboard entry.',
    };
  }

  const upstreamMsg =
    typeof params.fallbackSignInError?.message === 'string' &&
    params.fallbackSignInError.message.trim()
      ? params.fallbackSignInError.message.trim()
      : 'Account created, but automatic sign-in did not return a session. Please try signing in.';

  return {
    ok: false,
    status: params.fallbackSignInStatus && params.fallbackSignInStatus >= 400
      ? params.fallbackSignInStatus
      : 409,
    code:
      typeof params.fallbackSignInError?.code === 'string' &&
      params.fallbackSignInError.code.trim()
        ? params.fallbackSignInError.code.trim()
        : 'SIGNUP_SESSION_UNAVAILABLE',
    message: upstreamMsg,
  };
}

