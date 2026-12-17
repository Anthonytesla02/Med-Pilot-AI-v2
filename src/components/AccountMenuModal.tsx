import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { medPilotApi } from '../services/api';
import { SCHOOL_OPTIONS, type PublicRole } from '../types/medpilot';
import {
  getUserAvatarLabel,
  resolveInitialSchoolSelection,
  validatePasswordChangeForm,
  validatePersonalDetailsForm,
} from '../utils/accountSettings';

interface AccountMenuModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type AccountSectionTab = 'details' | 'password';

const ROLE_LABELS: Record<PublicRole, string> = {
  student: 'Student',
  teacher: 'Teacher / Preceptor',
  worker_intern: 'Worker / Intern',
};

export function AccountMenuModal({ isOpen, onClose }: AccountMenuModalProps) {
  const { profile, refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<AccountSectionTab>('details');

  // Personal details form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<PublicRole>('student');
  const [schoolName, setSchoolName] = useState<string>(SCHOOL_OPTIONS[0]);
  const [customSchoolName, setCustomSchoolName] = useState('');
  const [leaderboardOptIn, setLeaderboardOptIn] = useState(false);

  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsStatus, setDetailsStatus] = useState<string | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  // Password change state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Signing out state
  const [signingOut, setSigningOut] = useState(false);

  // Sync personal detail inputs when modal opens or profile refreshes
  useEffect(() => {
    if (!isOpen) return;
    const schoolSelection = resolveInitialSchoolSelection(
      profile?.customSchoolName || profile?.schoolName,
    );
    setFullName(profile?.fullName ?? '');
    setEmail(profile?.email ?? '');
    setDisplayName(profile?.displayName ?? '');
    setRole(
      profile?.role === 'teacher' || profile?.role === 'worker_intern'
        ? profile.role
        : 'student',
    );
    setSchoolName(schoolSelection.schoolName);
    setCustomSchoolName(schoolSelection.customSchoolName);
    setLeaderboardOptIn(Boolean(profile?.leaderboardOptIn));
  }, [isOpen, profile]);

  // Reset transient feedback & password inputs only when opening the modal
  useEffect(() => {
    if (!isOpen) return;
    setDetailsStatus(null);
    setDetailsError(null);
    setPasswordStatus(null);
    setPasswordError(null);
    setNewPassword('');
    setConfirmPassword('');
    setShowPasswords(false);
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const avatarLabel = getUserAvatarLabel(profile?.fullName, profile?.email);

  const handleSaveDetails = async (e: FormEvent) => {
    e.preventDefault();
    setDetailsStatus(null);
    setDetailsError(null);

    const validation = validatePersonalDetailsForm({
      fullName,
      email,
      displayName,
      schoolName,
      customSchoolName,
      role,
      leaderboardOptIn,
    });

    if (!validation.valid) {
      setDetailsError(validation.error);
      return;
    }

    const { normalized } = validation;
    const emailChanged =
      normalized.email !== (profile?.email ?? '').trim().toLowerCase();

    setSavingDetails(true);
    try {
      await medPilotApi.updateProfile({
        fullName: normalized.fullName,
        ...(emailChanged ? { email: normalized.email } : {}),
        ...(normalized.displayName ? { displayName: normalized.displayName } : {}),
        schoolName: normalized.schoolName,
        ...(normalized.schoolName === 'Other' && normalized.customSchoolName
          ? { customSchoolName: normalized.customSchoolName }
          : {}),
        ...(!profile?.isAdmin ? { role: normalized.role } : {}),
        leaderboardOptIn: normalized.leaderboardOptIn,
      });
      await refreshProfile();
      setDetailsStatus('Personal details updated.');
    } catch (err) {
      setDetailsError(
        err instanceof Error ? err.message : 'Unable to save personal details.',
      );
    } finally {
      setSavingDetails(false);
    }
  };

  const handleUpdatePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);
    setPasswordError(null);

    const validation = validatePasswordChangeForm({
      newPassword,
      confirmPassword,
    });

    if (!validation.valid) {
      setPasswordError(validation.error);
      return;
    }

    setUpdatingPassword(true);
    try {
      await medPilotApi.updatePassword({ newPassword });
      setNewPassword('');
      setConfirmPassword('');
      setPasswordStatus('Password updated successfully.');
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : 'Unable to update password.',
      );
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      onClose();
      navigate('/auth', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-start sm:justify-end sm:pt-16 sm:pr-6 p-0">
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs animate-fade-in"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-menu-title"
        data-testid="account-menu-dialog"
        className="relative z-10 w-full sm:w-[440px] max-h-[90dvh] sm:max-h-[calc(100dvh-5rem)] rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden animate-sheet-up"
      >
        {/* Top User Identity Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-[#F6F8F8] dark:bg-slate-950">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-full bg-teal-700 dark:bg-teal-600 text-white text-sm font-semibold flex items-center justify-center shrink-0 overflow-hidden">
              {profile?.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{avatarLabel}</span>
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="account-menu-title"
                className="font-display font-bold text-base text-slate-900 dark:text-white truncate"
              >
                {profile?.fullName || 'Account Settings'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                {profile?.email || 'Manage personal details & security'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close account settings"
            className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Section Segmented Control */}
        <div className="px-5 pt-3.5 pb-2 shrink-0">
          <div
            role="tablist"
            aria-label="Account Settings Sections"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'details'}
              onClick={() => setActiveTab('details')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'details'
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 font-semibold shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Personal Details</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'password'}
              onClick={() => setActiveTab('password')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'password'
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 font-semibold shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Password</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-4">
          {activeTab === 'details' ? (
            <form onSubmit={handleSaveDetails} className="space-y-3.5">
              {detailsStatus && (
                <p
                  role="status"
                  className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/70 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300"
                >
                  {detailsStatus}
                </p>
              )}
              {detailsError && (
                <p
                  role="alert"
                  className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
                >
                  {detailsError}
                </p>
              )}

              <div>
                <label
                  htmlFor="account-full-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Full Name
                </label>
                <input
                  id="account-full-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="account-email"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Email Address
                </label>
                <input
                  id="account-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="account-display-name"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Display Name
                  </label>
                  <input
                    id="account-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Leaderboard handle"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="account-role"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Role
                  </label>
                  {profile?.isAdmin ? (
                    <div
                      id="account-role"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 text-sm text-slate-700 dark:text-slate-300 flex items-center"
                    >
                      Administrator
                    </div>
                  ) : (
                    <select
                      id="account-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as PublicRole)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                    >
                      {(Object.keys(ROLE_LABELS) as PublicRole[]).map((roleKey) => (
                        <option key={roleKey} value={roleKey}>
                          {ROLE_LABELS[roleKey]}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="account-school"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Institution
                </label>
                <select
                  id="account-school"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                >
                  {SCHOOL_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              {schoolName === 'Other' && (
                <div>
                  <label
                    htmlFor="account-custom-school"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Institution Name
                  </label>
                  <input
                    id="account-custom-school"
                    type="text"
                    value={customSchoolName}
                    onChange={(e) => setCustomSchoolName(e.target.value)}
                    placeholder="Enter your institution name"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              )}

              <label className="flex items-center gap-3 min-h-[40px] cursor-pointer text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={leaderboardOptIn}
                  onChange={(e) => setLeaderboardOptIn(e.target.checked)}
                  className="accent-teal-700 w-4 h-4 shrink-0"
                />
                <span>Show my display name on the learner leaderboard</span>
              </label>

              <button
                type="submit"
                disabled={savingDetails}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                {savingDetails && (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                )}
                <span>{savingDetails ? 'Saving...' : 'Save Personal Details'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleUpdatePassword} className="space-y-3.5">
              {passwordStatus && (
                <p
                  role="status"
                  className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/70 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300"
                >
                  {passwordStatus}
                </p>
              )}
              {passwordError && (
                <p
                  role="alert"
                  className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
                >
                  {passwordError}
                </p>
              )}

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Choose a strong password with at least 8 characters to secure your Med Pilot AI account.
              </p>

              <div>
                <label
                  htmlFor="account-new-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="account-new-password"
                    type={showPasswords ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full min-h-[44px] pl-3.5 pr-11 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    aria-label={showPasswords ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                  >
                    {showPasswords ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="account-confirm-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Confirm New Password
                </label>
                <input
                  id="account-confirm-password"
                  type={showPasswords ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={updatingPassword || !newPassword || !confirmPassword}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                {updatingPassword && (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                )}
                <span>{updatingPassword ? 'Updating...' : 'Update Password'}</span>
              </button>
            </form>
          )}
        </div>

        {/* Bottom Session Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 flex items-center justify-between gap-2 pb-safe shrink-0">
          {profile?.isAdmin ? (
            <Link
              to="/admin"
              onClick={onClose}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-teal-700 dark:border-teal-500 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Admin Console</span>
            </Link>
          ) : (
            <Link
              to="/profile"
              onClick={onClose}
              className="min-h-[44px] px-2 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 inline-flex items-center transition-colors"
            >
              Credits &amp; Analytics
            </Link>
          )}

          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            {signingOut ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
