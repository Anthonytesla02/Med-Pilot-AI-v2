import { SCHOOL_OPTIONS, type PublicRole } from '../types/medpilot';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getUserAvatarLabel(
  fullName?: string | null,
  email?: string | null,
): string {
  const cleanedName = (fullName || '').trim();
  if (cleanedName) {
    const parts = cleanedName.split(/\s+/).filter(Boolean);
    const initials = parts
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
    if (initials) return initials;
  }

  const cleanedEmail = (email || '').trim();
  if (cleanedEmail) {
    return cleanedEmail[0].toUpperCase();
  }

  return 'M';
}

export interface PersonalDetailsInput {
  fullName: string;
  email: string;
  displayName: string;
  schoolName: string;
  customSchoolName: string;
  role: PublicRole;
  leaderboardOptIn: boolean;
}

export interface NormalizedPersonalDetails {
  fullName: string;
  email: string;
  displayName: string;
  schoolName: string;
  customSchoolName: string;
  role: PublicRole;
  leaderboardOptIn: boolean;
}

export type PersonalDetailsValidation =
  | { valid: true; normalized: NormalizedPersonalDetails }
  | { valid: false; error: string };

export function resolveInitialSchoolSelection(schoolValue?: string | null): {
  schoolName: string;
  customSchoolName: string;
} {
  const trimmed = (schoolValue || '').trim();
  const isPreset = SCHOOL_OPTIONS.slice(0, -1).some((opt) => opt === trimmed);
  if (isPreset) {
    return { schoolName: trimmed, customSchoolName: '' };
  }
  if (!trimmed) {
    return { schoolName: SCHOOL_OPTIONS[0], customSchoolName: '' };
  }
  return { schoolName: 'Other', customSchoolName: trimmed };
}

export function validatePersonalDetailsForm(
  input: PersonalDetailsInput,
): PersonalDetailsValidation {
  const fullName = input.fullName.trim();
  if (fullName.length < 2) {
    return { valid: false, error: 'Please enter your full name (at least 2 characters).' };
  }

  const email = input.email.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }

  const schoolName = input.schoolName.trim() || SCHOOL_OPTIONS[0];
  const customSchoolName = input.customSchoolName.trim();
  if (schoolName === 'Other' && customSchoolName.length < 2) {
    return { valid: false, error: 'Please specify your institution name.' };
  }

  return {
    valid: true,
    normalized: {
      fullName,
      email,
      displayName: input.displayName.trim(),
      schoolName,
      customSchoolName: schoolName === 'Other' ? customSchoolName : '',
      role: input.role,
      leaderboardOptIn: Boolean(input.leaderboardOptIn),
    },
  };
}

export type PasswordChangeValidation =
  | { valid: true }
  | { valid: false; error: string };

export function validatePasswordChangeForm(input: {
  newPassword: string;
  confirmPassword: string;
}): PasswordChangeValidation {
  if (input.newPassword.length < 8) {
    return { valid: false, error: 'New password must be at least 8 characters.' };
  }
  if (input.newPassword !== input.confirmPassword) {
    return { valid: false, error: 'New password and confirmation do not match.' };
  }
  return { valid: true };
}
