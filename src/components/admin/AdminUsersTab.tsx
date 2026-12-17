import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Coins,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Loader2,
  Pill,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { SCHOOL_OPTIONS, type AdminUserRecord, type AdminUserUpdatePayload } from '../../types/medpilot';
import { calculateReputationScore, resolveReputationTier } from '../../utils/reputationEngine';

interface AdminUsersTabProps {
  users: AdminUserRecord[];
  totalUsers?: number;
  currentAdminId?: string | null;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onSearchSubmit: (e: FormEvent) => Promise<void> | void;
  onRefreshUsers: () => Promise<void> | void;
  onUpdateUser: (payload: AdminUserUpdatePayload) => Promise<AdminUserRecord | null>;
  onUpdateUserPassword: (userId: string, newPassword: string) => Promise<void>;
  onDeleteUser: (userId: string, label: string) => Promise<void>;
}

const ROLE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'student', label: 'Pharmacy Student' },
  { value: 'worker_intern', label: 'Intern / Pharmacist' },
  { value: 'teacher', label: 'Lecturer / Preceptor' },
  { value: 'admin', label: 'Administrator' },
];

const PAGE_SIZE = 20;

function UserAvatar({
  src,
  label,
  sizeClass,
  fallbackClass,
}: {
  src?: string | null;
  label: string;
  sizeClass: string;
  fallbackClass: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={label}
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-lg flex items-center justify-center font-semibold shrink-0 ${fallbackClass}`}
    >
      {label.slice(0, 2).toUpperCase()}
    </div>
  );
}

export function AdminUsersTab({
  users,
  totalUsers,
  currentAdminId,
  searchQuery,
  onSearchQueryChange,
  onSearchSubmit,
  onRefreshUsers,
  onUpdateUser,
  onUpdateUserPassword,
  onDeleteUser,
}: AdminUsersTabProps) {
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const inspectorRef = useRef<HTMLElement | null>(null);

  // Account details form state
  const [editEmail, setEditEmail] = useState('');
  const [editFullName, setEditFullName] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [editSchoolName, setEditSchoolName] = useState('');
  const [editCustomSchoolName, setEditCustomSchoolName] = useState('');
  const [editLeaderboardOptIn, setEditLeaderboardOptIn] = useState(true);
  const [editRoles, setEditRoles] = useState<string[]>(['student']);
  const [savingProfile, setSavingProfile] = useState(false);

  // Credit adjustment form state
  const [creditAdjAmount, setCreditAdjAmount] = useState('10');
  const [creditAdjReason, setCreditAdjReason] = useState('');
  const [savingCreditAdj, setSavingCreditAdj] = useState(false);

  // Reputation & streaks form state
  const [editRareCredits, setEditRareCredits] = useState('0');
  const [editRegularCredits, setEditRegularCredits] = useState('0');
  const [editCurrentStreak, setEditCurrentStreak] = useState('0');
  const [editLongestStreak, setEditLongestStreak] = useState('0');
  const [savingReputation, setSavingReputation] = useState(false);

  // Separate confirmed password reset form state (never persisted or exposed after submit)
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswordFields, setShowPasswordFields] = useState(false);
  const [confirmPasswordAck, setConfirmPasswordAck] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordUpdateNotice, setPasswordUpdateNotice] = useState<string | null>(null);

  // Delete & feedback banners
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) ?? null,
    [users, selectedUserId],
  );

  const totalPages = Math.max(1, Math.ceil(users.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedUsers = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return users.slice(start, start + PAGE_SIZE);
  }, [users, safePage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const hydrateEditorFromUser = (user: AdminUserRecord) => {
    setEditEmail(user.email || '');
    setEditFullName(user.full_name || '');
    setEditDisplayName(user.display_name || '');
    setEditAvatarUrl(user.avatar_url || '');
    setEditSchoolName(user.school_name || '');
    setEditCustomSchoolName(user.custom_school_name || '');
    setEditLeaderboardOptIn(user.leaderboard_opt_in !== false);
    setEditRoles(user.roles && user.roles.length > 0 ? [...user.roles] : ['student']);
    setEditRareCredits(String(user.rareCredits ?? 0));
    setEditRegularCredits(String(user.regularCredits ?? 0));
    setEditCurrentStreak(String(user.currentStreak ?? 0));
    setEditLongestStreak(String(user.longestStreak ?? 0));
  };

  useEffect(() => {
    if (!selectedUser) return;
    hydrateEditorFromUser(selectedUser);
    setCreditAdjAmount('10');
    setCreditAdjReason('');
    setNewPassword('');
    setConfirmPassword('');
    setConfirmPasswordAck(false);
    setShowPasswordFields(false);
    setPasswordUpdateNotice(null);
    setLocalError(null);
    setLocalSuccess(null);
    setConfirmDeleteId(null);
  }, [selectedUser?.id]);

  const schoolSelectOptions = useMemo(() => {
    const base = [...SCHOOL_OPTIONS] as string[];
    const current = editSchoolName.trim();
    if (current && !base.includes(current)) {
      return [current, ...base];
    }
    return base;
  }, [editSchoolName]);

  const previewScore = useMemo(() => {
    const rare = Math.max(0, Math.floor(Number(editRareCredits) || 0));
    const regular = Math.max(0, Math.floor(Number(editRegularCredits) || 0));
    const longest = Math.max(0, Math.floor(Number(editLongestStreak) || 0));
    return calculateReputationScore({
      rareCredits: rare,
      regularCredits: regular,
      longestStreak: longest,
    });
  }, [editRareCredits, editRegularCredits, editLongestStreak]);

  const previewTier = useMemo(() => resolveReputationTier(previewScore), [previewScore]);

  const parsedCreditAmount = useMemo(() => {
    const num = Number(creditAdjAmount);
    if (!Number.isFinite(num) || !Number.isInteger(num)) return null;
    return num;
  }, [creditAdjAmount]);

  const resultingBalancePreview = useMemo(() => {
    if (!selectedUser) return 0;
    const base = selectedUser.credits ?? 0;
    return base + (parsedCreditAmount ?? 0);
  }, [selectedUser, parsedCreditAmount]);

  const handleOpenEditor = (user: AdminUserRecord) => {
    if (selectedUserId === user.id) {
      setSelectedUserId(null);
      return;
    }
    setSelectedUserId(user.id);
    window.setTimeout(() => {
      inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setLocalError(null);
    try {
      await onRefreshUsers();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to refresh user directory.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleToggleRole = (roleValue: string) => {
    if (!selectedUser) return;
    const isSelfAdminLock = selectedUser.id === currentAdminId && roleValue === 'admin';
    if (isSelfAdminLock) return;

    setEditRoles((prev) => {
      const hasRole = prev.includes(roleValue);
      if (hasRole) {
        if (prev.length <= 1) return prev;
        return prev.filter((r) => r !== roleValue);
      }
      return [...prev, roleValue];
    });
  };

  const handleSaveProfileDetails = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    setLocalError(null);
    setLocalSuccess(null);

    const normalizedEmail = editEmail.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (editFullName.trim().length < 2) {
      setLocalError('Full name must be at least 2 characters.');
      return;
    }
    if (editRoles.length === 0) {
      setLocalError('At least one role must remain assigned to the user.');
      return;
    }
    if (selectedUser.id === currentAdminId && !editRoles.includes('admin')) {
      setLocalError('You cannot remove your own administrator role.');
      return;
    }
    const trimmedSchool = editSchoolName.trim();
    const trimmedCustomSchool = editCustomSchoolName.trim();
    if (trimmedSchool === 'Other' && trimmedCustomSchool.length < 2) {
      setLocalError('Custom school name is required when school is set to "Other".');
      return;
    }
    const trimmedAvatar = editAvatarUrl.trim();
    if (trimmedAvatar) {
      try {
        const parsedUrl = new URL(trimmedAvatar);
        if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
          setLocalError('Avatar URL must start with http:// or https://.');
          return;
        }
      } catch {
        setLocalError('Please enter a valid Avatar URL or clear it.');
        return;
      }
    }

    setSavingProfile(true);
    try {
      const updated = await onUpdateUser({
        userId: selectedUser.id,
        email: normalizedEmail,
        fullName: editFullName.trim(),
        displayName: editDisplayName.trim() ? editDisplayName.trim() : null,
        avatarUrl: trimmedAvatar ? trimmedAvatar : null,
        schoolName: trimmedSchool ? trimmedSchool : null,
        customSchoolName:
          trimmedSchool === 'Other' && trimmedCustomSchool ? trimmedCustomSchool : null,
        leaderboardOptIn: editLeaderboardOptIn,
        roles: editRoles,
      });
      if (updated) {
        hydrateEditorFromUser(updated);
      }
      setLocalSuccess(
        `Saved account updates for ${updated?.email || normalizedEmail} (updated: true).`,
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to save user details.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleApplyCreditAdjustment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    setLocalError(null);
    setLocalSuccess(null);

    if (parsedCreditAmount === null || parsedCreditAmount === 0) {
      setLocalError('Credit adjustment amount must be a non-zero integer.');
      return;
    }
    if (parsedCreditAmount < -100_000 || parsedCreditAmount > 100_000) {
      setLocalError('Credit adjustment amount must be between -100,000 and 100,000.');
      return;
    }
    if (resultingBalancePreview < 0) {
      setLocalError(
        `Adjustment of ${parsedCreditAmount} would drop balance below 0 (current: ${selectedUser.credits ?? 0} cr).`,
      );
      return;
    }
    const trimmedReason = creditAdjReason.trim();
    if (trimmedReason.length < 3) {
      setLocalError('Please enter an adjustment reason of at least 3 characters.');
      return;
    }

    setSavingCreditAdj(true);
    try {
      const updated = await onUpdateUser({
        userId: selectedUser.id,
        creditAdjustment: {
          amount: parsedCreditAmount,
          reason: trimmedReason,
        },
      });
      setCreditAdjReason('');
      setLocalSuccess(
        `Credit adjustment (${parsedCreditAmount > 0 ? `+${parsedCreditAmount}` : parsedCreditAmount}) applied. New balance: ${updated?.credits ?? resultingBalancePreview} cr.`,
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to apply credit adjustment.');
    } finally {
      setSavingCreditAdj(false);
    }
  };

  const handleSaveReputationAndStreaks = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    const rareNum = Math.max(0, Math.floor(Number(editRareCredits) || 0));
    const regularNum = Math.max(0, Math.floor(Number(editRegularCredits) || 0));
    const currStreakNum = Math.max(0, Math.floor(Number(editCurrentStreak) || 0));
    const longestStreakNum = Math.max(currStreakNum, Math.floor(Number(editLongestStreak) || 0));

    setSavingReputation(true);
    setLocalError(null);
    setLocalSuccess(null);
    try {
      const updated = await onUpdateUser({
        userId: selectedUser.id,
        rareCredits: rareNum,
        regularCredits: regularNum,
        currentStreak: currStreakNum,
        longestStreak: longestStreakNum,
      });
      if (updated) {
        setEditRareCredits(String(updated.rareCredits ?? rareNum));
        setEditRegularCredits(String(updated.regularCredits ?? regularNum));
        setEditCurrentStreak(String(updated.currentStreak ?? currStreakNum));
        setEditLongestStreak(String(updated.longestStreak ?? longestStreakNum));
      }
      setLocalSuccess(`Updated reputation points (${previewScore} pts) & streaks on the backend.`);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to update reputation points.');
    } finally {
      setSavingReputation(false);
    }
  };

  const handleSubmitPasswordReset = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    setLocalError(null);
    setPasswordUpdateNotice(null);

    if (newPassword.length < 8 || newPassword.length > 128 || !newPassword.trim()) {
      setLocalError('New password must be between 8 and 128 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setLocalError('New password and confirmation password do not match.');
      return;
    }
    if (!confirmPasswordAck) {
      setLocalError('Please check the confirmation box before resetting the password.');
      return;
    }

    const passwordToSubmit = newPassword;
    setSavingPassword(true);
    try {
      await onUpdateUserPassword(selectedUser.id, passwordToSubmit);
      setNewPassword('');
      setConfirmPassword('');
      setConfirmPasswordAck(false);
      setShowPasswordFields(false);
      setPasswordUpdateNotice(
        `Password updated for ${selectedUser.email || selectedUser.id} (passwordUpdated: true). Deliver the new password through a secure channel and instruct them to sign out and sign back in.`,
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to reset user password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleConfirmDelete = async (user: AdminUserRecord) => {
    setDeletingId(user.id);
    setLocalError(null);
    setLocalSuccess(null);
    try {
      await onDeleteUser(user.id, user.full_name || user.email || user.id);
      if (selectedUserId === user.id) {
        setSelectedUserId(null);
      }
      setConfirmDeleteId(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to delete user.');
    } finally {
      setDeletingId(null);
    }
  };

  const displayedTotal = totalUsers ?? users.length;

  return (
    <div className="space-y-5">
      {/* Header & Search Bar */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                Learner & Account Directory ({displayedTotal})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Edit user profiles, school details, roles, credit adjustments, password resets, or inspect completed progress.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
            <form onSubmit={onSearchSubmit} className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-initial">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder="Search name, email, school..."
                  className="min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white w-full sm:w-64"
                />
              </div>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                Search
              </button>
            </form>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </section>

      {/* Selected User Inspector & Backend Management Panel */}
      {selectedUser && (
        <section
          ref={inspectorRef}
          aria-label="Manage selected user"
          data-testid="admin-user-editor"
          className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-teal-600/30 dark:border-teal-500/30 p-4 sm:p-6 space-y-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="flex items-start gap-3">
              <UserAvatar
                src={selectedUser.avatar_url}
                label={selectedUser.full_name || selectedUser.email || 'User'}
                sizeClass="w-11 h-11 rounded-xl"
                fallbackClass="bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-sm text-teal-800 dark:text-teal-300"
              />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display font-semibold text-lg text-slate-900 dark:text-white">
                    {selectedUser.full_name || selectedUser.display_name || 'Learner'}
                  </h3>
                  <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-xs font-semibold text-teal-800 dark:text-teal-300">
                    {(selectedUser.roles || ['student']).join(', ')}
                  </span>
                  {selectedUser.id === currentAdminId && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
                      Current Admin
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  {selectedUser.email || 'No email'} · ID: {selectedUser.id}
                  {selectedUser.leaderboard_opt_in === false ? ' · Leaderboard: Opted Out' : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedUserId(null)}
              className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Close Editor</span>
            </button>
          </div>

          {localError && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              {localError}
            </div>
          )}
          {localSuccess && (
            <div
              role="status"
              className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-2 w-full"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{localSuccess}</span>
            </div>
          )}

          {/* Quick Summary KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Credits Balance
              </p>
              <p className="font-mono text-lg font-bold text-teal-700 dark:text-teal-400 mt-0.5 tabular-nums">
                {selectedUser.credits ?? 0} left · {selectedUser.creditsSpent ?? 0} spent
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Selar verified: {selectedUser.verifiedPurchasedCredits ?? 0} cr
              </p>
            </div>
            <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Reputation & Streak
              </p>
              <p className="font-mono text-lg font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {selectedUser.reputationScore ?? 0} pts
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {selectedUser.reputationTier || 'Apprentice'} · {selectedUser.currentStreak ?? 0}d streak
              </p>
            </div>
            <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Courses & Quizzes
              </p>
              <p className="font-mono text-lg font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {selectedUser.modulesStartedCount ?? selectedUser.modules?.length ?? 0} started ·{' '}
                {selectedUser.modulesCompletedCount ?? 0} done
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Module Quizzes: {selectedUser.modulesQuizPassedCount ?? 0}/
                {selectedUser.modulesQuizTriedCount ?? 0} passed
              </p>
            </div>
            <div className="rounded-xl bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Tests, Cases & Drugs
              </p>
              <p className="font-mono text-lg font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                Tests {selectedUser.testsCompletedCount ?? 0}/{selectedUser.testsTriedCount ?? 0} ·{' '}
                {selectedUser.testsPassedCount ?? 0} pass
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Cases {selectedUser.casesSolvedCount ?? 0}/{selectedUser.casesTriedCount ?? 0} (Avg{' '}
                {selectedUser.casesAvgScore != null ? `${selectedUser.casesAvgScore}%` : '—'}) · Drugs{' '}
                {selectedUser.drugQuizzesCount ?? 0}
              </p>
            </div>
          </div>

          {/* Forms Grid: Account Profile Details + Credit Adjustment & Reputation */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Form 1: Profile, School, Avatar, Leaderboard & Multi-Role Update Form */}
            <form
              onSubmit={handleSaveProfileDetails}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserCog className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                  <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                    Account Profile, School & Roles
                  </h4>
                </div>
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  Leave optional fields blank to clear
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="admin-edit-email"
                    className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Email Address
                  </label>
                  <input
                    id="admin-edit-email"
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="admin-edit-fullname"
                    className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Full Name
                  </label>
                  <input
                    id="admin-edit-fullname"
                    type="text"
                    required
                    minLength={2}
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="admin-edit-displayname"
                      className="block text-xs text-slate-500 dark:text-slate-400"
                    >
                      Display Name
                    </label>
                    {editDisplayName && (
                      <button
                        type="button"
                        onClick={() => setEditDisplayName('')}
                        className="text-[11px] text-slate-500 hover:text-red-600 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    id="admin-edit-displayname"
                    type="text"
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    placeholder="Blank clears to null"
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="admin-edit-avatar"
                      className="block text-xs text-slate-500 dark:text-slate-400"
                    >
                      Avatar URL
                    </label>
                    {editAvatarUrl && (
                      <button
                        type="button"
                        onClick={() => setEditAvatarUrl('')}
                        className="text-[11px] text-slate-500 hover:text-red-600 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    id="admin-edit-avatar"
                    type="url"
                    value={editAvatarUrl}
                    onChange={(e) => setEditAvatarUrl(e.target.value)}
                    placeholder="https://... (blank clears)"
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="admin-edit-school"
                    className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                  >
                    School / Institution
                  </label>
                  <select
                    id="admin-edit-school"
                    value={editSchoolName}
                    onChange={(e) => {
                      const nextSchool = e.target.value;
                      setEditSchoolName(nextSchool);
                      if (nextSchool !== 'Other') {
                        setEditCustomSchoolName('');
                      }
                    }}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">None / Clear school</option>
                    {schoolSelectOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {editSchoolName === 'Other' && (
                  <div>
                    <label
                      htmlFor="admin-edit-custom-school"
                      className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Custom School Name (Required)
                    </label>
                    <input
                      id="admin-edit-custom-school"
                      type="text"
                      required
                      minLength={2}
                      value={editCustomSchoolName}
                      onChange={(e) => setEditCustomSchoolName(e.target.value)}
                      placeholder="Enter institution name"
                      className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                )}
              </div>

              {/* Multi-Role Checkboxes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Assigned Roles (select at least one)
                  </span>
                  {selectedUser.id === currentAdminId && (
                    <span className="text-[11px] text-amber-700 dark:text-amber-400">
                      Self admin role locked
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ROLE_OPTIONS.map((roleOpt) => {
                    const checked = editRoles.includes(roleOpt.value);
                    const disabledSelfAdmin =
                      selectedUser.id === currentAdminId && roleOpt.value === 'admin';
                    return (
                      <label
                        key={roleOpt.value}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                          checked
                            ? 'border-teal-600/50 bg-teal-50/70 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200'
                            : 'border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                        } ${disabledSelfAdmin ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabledSelfAdmin}
                          onChange={() => handleToggleRole(roleOpt.value)}
                          className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                        />
                        <span className="font-medium">{roleOpt.label}</span>
                        <span className="ml-auto font-mono text-[10px] opacity-70">
                          {roleOpt.value}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editLeaderboardOptIn}
                  onChange={(e) => setEditLeaderboardOptIn(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>Opt-in to public learner leaderboard</span>
              </label>

              <div className="pt-1 flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="min-h-[38px] px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {savingProfile ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Save Account Details</span>
                </button>
              </div>
            </form>

            {/* Right Column: Credit Adjustment + Reputation Points & Streaks */}
            <div className="space-y-4">
              {/* Form 2: Auditable Credit Adjustment */}
              <form
                onSubmit={handleApplyCreditAdjustment}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Coins className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                      Credit Adjustment
                    </h4>
                  </div>
                  <span className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                    Current: <strong>{selectedUser.credits ?? 0}</strong> cr → New:{' '}
                    <strong
                      className={
                        resultingBalancePreview < 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-teal-700 dark:text-teal-400'
                      }
                    >
                      {resultingBalancePreview}
                    </strong>{' '}
                    cr
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="admin-credit-adj-amount"
                      className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Adjustment Amount (+/-)
                    </label>
                    <input
                      id="admin-credit-adj-amount"
                      type="number"
                      step={1}
                      min={-100000}
                      max={100000}
                      required
                      value={creditAdjAmount}
                      onChange={(e) => setCreditAdjAmount(e.target.value)}
                      className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-7 flex flex-wrap gap-1.5">
                    {[5, 10, 50, -5, -10].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCreditAdjAmount(String(preset))}
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-mono text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        {preset > 0 ? `+${preset}` : preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-credit-adj-reason"
                    className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Audit Reason (minimum 3 characters)
                  </label>
                  <input
                    id="admin-credit-adj-reason"
                    type="text"
                    required
                    minLength={3}
                    maxLength={240}
                    value={creditAdjReason}
                    onChange={(e) => setCreditAdjReason(e.target.value)}
                    placeholder="e.g., Support credit grant, Selar manual reconciliation"
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingCreditAdj || resultingBalancePreview < 0}
                    className="min-h-[38px] px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {savingCreditAdj ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Apply Credit Adjustment</span>
                  </button>
                </div>
              </form>

              {/* Form 3: Reputation Points & Streaks */}
              <form
                onSubmit={handleSaveReputationAndStreaks}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                      Reputation Points & Streaks
                    </h4>
                  </div>
                  <span className="text-xs font-mono text-slate-600 dark:text-slate-300">
                    Preview: <strong>{previewScore}</strong> pts ({previewTier.tierLabel})
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label
                      htmlFor="admin-edit-merits"
                      className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Clinical Merits
                    </label>
                    <input
                      id="admin-edit-merits"
                      type="number"
                      min={0}
                      max={100000}
                      value={editRareCredits}
                      onChange={(e) => setEditRareCredits(e.target.value)}
                      className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-edit-marks"
                      className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Study Marks
                    </label>
                    <input
                      id="admin-edit-marks"
                      type="number"
                      min={0}
                      max={100000}
                      value={editRegularCredits}
                      onChange={(e) => setEditRegularCredits(e.target.value)}
                      className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-edit-streak"
                      className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Current Streak
                    </label>
                    <input
                      id="admin-edit-streak"
                      type="number"
                      min={0}
                      max={10000}
                      value={editCurrentStreak}
                      onChange={(e) => setEditCurrentStreak(e.target.value)}
                      className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-edit-longest-streak"
                      className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Best Streak
                    </label>
                    <input
                      id="admin-edit-longest-streak"
                      type="number"
                      min={0}
                      max={10000}
                      value={editLongestStreak}
                      onChange={(e) => setEditLongestStreak(e.target.value)}
                      className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F6F8F8] dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingReputation}
                    className="min-h-[36px] px-4 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {savingReputation ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Award className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Save Points & Streaks</span>
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Separate Confirmed Password Reset Form */}
          <form
            onSubmit={handleSubmitPasswordReset}
            data-testid="admin-password-reset-form"
            className="rounded-xl border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/10 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Reset User Password
                </h4>
              </div>
              <span className="text-[11px] text-amber-800 dark:text-amber-300">
                8–128 characters · Never stored or displayed after reset
              </span>
            </div>

            {passwordUpdateNotice && (
              <div
                role="status"
                className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{passwordUpdateNotice}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="admin-reset-new-password"
                  className="block text-xs text-slate-600 dark:text-slate-300 mb-1"
                >
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="admin-reset-new-password"
                    type={showPasswordFields ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="8 to 128 characters"
                    className="w-full min-h-[38px] pl-3 pr-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    aria-label={showPasswordFields ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPasswordFields((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 dark:text-slate-400 cursor-pointer"
                  >
                    {showPasswordFields ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-reset-confirm-password"
                  className="block text-xs text-slate-600 dark:text-slate-300 mb-1"
                >
                  Confirm New Password
                </label>
                <input
                  id="admin-reset-confirm-password"
                  type={showPasswordFields ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmPasswordAck}
                  onChange={(e) => setConfirmPasswordAck(e.target.checked)}
                  className="rounded border-slate-300 text-amber-700 focus:ring-amber-600"
                />
                <span>I confirm replacing this account&apos;s password immediately.</span>
              </label>

              <button
                type="submit"
                disabled={savingPassword}
                className="min-h-[38px] px-4 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                {savingPassword ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Update Password</span>
              </button>
            </div>
          </form>

          {/* Courses / Modules Progress & Completed Tests Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Modules & Courses Progress */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                  <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                    Courses & Modules Progress ({selectedUser.modules?.length ?? 0})
                  </h4>
                </div>
              </div>

              {!selectedUser.modules || selectedUser.modules.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                  No synced course or module activity recorded for this account yet. Activity syncs automatically as the learner opens modules or completes lessons.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                  {selectedUser.modules.map((mod) => (
                    <div
                      key={mod.moduleId}
                      className="rounded-lg bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {mod.moduleTitle}
                        </p>
                        <span className="text-xs font-mono font-semibold text-teal-700 dark:text-teal-400 shrink-0">
                          {mod.completionPercent}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-teal-600 rounded-full"
                          style={{ width: `${Math.min(100, Math.max(0, mod.completionPercent))}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>
                          Lessons: {mod.completedSubtopics} / {mod.subtopicCount}
                        </span>
                        <span>
                          Quiz:{' '}
                          {mod.bestQuizScore != null
                            ? `${mod.bestQuizScore}% (${mod.quizPassed ? 'Passed' : 'Attempted'})`
                            : 'Not taken'}
                          {mod.isPurchased ? ' · Unlocked' : ''}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Completed Tests Breakdown */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardCheck
                    className="w-4 h-4 text-teal-700 dark:text-teal-400"
                    aria-hidden="true"
                  />
                  <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                    Tests Completed ({selectedUser.testsCompleted?.length ?? 0})
                  </h4>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                  <Stethoscope className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{selectedUser.casesSolvedCount ?? 0} cases solved</span>
                </span>
              </div>

              {!selectedUser.testsCompleted || selectedUser.testsCompleted.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                  No completed practice tests recorded for this user yet.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {selectedUser.testsCompleted.map((t) => (
                    <div
                      key={t.testId}
                      className="rounded-lg bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {t.testTitle}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {t.attempts} {t.attempts === 1 ? 'attempt' : 'attempts'} ·{' '}
                          {new Date(t.completedAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-mono font-bold text-teal-700 dark:text-teal-400">
                          Best: {t.bestScore}%
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          Last: {t.lastScore}%
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Case Study Gradings & Drug Practice Quizzes */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Case Gradings */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                  <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                    Case Study Gradings ({selectedUser.caseGradings?.length ?? 0})
                  </h4>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {selectedUser.casesPassedCount ?? 0} passed · Avg{' '}
                  {selectedUser.casesAvgScore != null ? `${selectedUser.casesAvgScore}%` : '—'}
                </span>
              </div>

              {!selectedUser.caseGradings || selectedUser.caseGradings.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                  No graded case studies recorded for this account yet (Tried:{' '}
                  {selectedUser.casesTriedCount ?? 0}, Unlocked: {selectedUser.casesUnlockedCount ?? 0}).
                </p>
              ) : (
                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                  {selectedUser.caseGradings.map((g) => (
                    <div
                      key={g.id}
                      className="rounded-lg bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {g.caseTitle || g.topic}
                        </p>
                        <span
                          className={`text-xs font-mono font-bold shrink-0 ${
                            g.passed
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {g.score}% ({g.passed ? 'Pass' : 'Review'})
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                        Dx {g.diagnosisScore}% ({g.diagnosisCorrect ? 'Match' : 'Miss'}) · Tx{' '}
                        {g.treatmentScore}% · {new Date(g.timestamp).toLocaleDateString()}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Student Dx: {g.studentDiagnosis || '—'} · Expected:{' '}
                        {g.expectedDiagnosis || '—'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Drug Practice Quiz History */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Pill className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                  <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                    Drug Practice Quizzes ({selectedUser.drugQuizHistory?.length ?? 0})
                  </h4>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {selectedUser.drugQuizzesPassedCount ?? 0} passed · Avg{' '}
                  {selectedUser.drugQuizAvgScore != null ? `${selectedUser.drugQuizAvgScore}%` : '—'}
                </span>
              </div>

              {!selectedUser.drugQuizHistory || selectedUser.drugQuizHistory.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                  No drug practice quiz attempts recorded for this user yet.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {selectedUser.drugQuizHistory.map((dq) => (
                    <div
                      key={dq.id}
                      className="rounded-lg bg-[#F6F8F8] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {dq.category || 'All Drug Categories'}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                          {dq.correct}/{dq.total} correct ·{' '}
                          {new Date(dq.timestamp).toLocaleDateString()}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-mono font-bold shrink-0 ${
                          dq.passed
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {dq.score}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Delete User Action Row */}
          {selectedUser.id !== currentAdminId && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Removing an account revokes active backend sessions, removes stored progress, and hides the user from the directory.
              </p>
              {confirmDeleteId === selectedUser.id ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={deletingId === selectedUser.id}
                    onClick={() => void handleConfirmDelete(selectedUser)}
                    className="min-h-[36px] px-3.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {deletingId === selectedUser.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Confirm Permanent Delete</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedUser.id)}
                  className="min-h-[36px] px-3.5 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Delete User Account</span>
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* Full Users Table */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        {users.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No user accounts matched your search.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-[#F6F8F8]/70 dark:bg-slate-950/60">
                  <tr>
                    <th className="py-3 px-4 font-medium">User</th>
                    <th className="py-3 px-4 font-medium">Role & School</th>
                    <th className="py-3 px-4 font-medium">Credits</th>
                    <th className="py-3 px-4 font-medium">Points & Streak</th>
                    <th className="py-3 px-4 font-medium">Courses & Tests</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paginatedUsers.map((u) => {
                    const isSelected = u.id === selectedUserId;
                    const isSelf = u.id === currentAdminId;
                    const schoolLabel =
                      u.school_name === 'Other' && u.custom_school_name
                        ? `Other — ${u.custom_school_name}`
                        : u.school_name || 'No school set';
                    return (
                      <tr
                        key={u.id}
                        className={
                          isSelected
                            ? 'bg-teal-50/50 dark:bg-teal-950/20'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                        }
                      >
                        <td className="py-3 px-4 align-top">
                          <div className="flex items-start gap-2.5">
                            <UserAvatar
                              src={u.avatar_url}
                              label={u.full_name || u.email || 'User'}
                              sizeClass="w-8 h-8 mt-0.5"
                              fallbackClass="bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300"
                            />
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {u.full_name || u.display_name || 'Learner'}
                                {u.display_name && u.full_name && u.display_name !== u.full_name ? (
                                  <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                                    (@{u.display_name})
                                  </span>
                                ) : null}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                              {u.created_at && (
                                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                                  Joined {new Date(u.created_at).toLocaleDateString()}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top">
                          <div className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                            {u.roles?.includes('admin') && (
                              <ShieldCheck
                                className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <span>{(u.roles || ['student']).join(', ')}</span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {schoolLabel}
                          </p>
                          {u.leaderboard_opt_in === false && (
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                              Leaderboard hidden
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top font-mono tabular-nums">
                          <span className="font-semibold text-teal-700 dark:text-teal-400">
                            {u.credits ?? 0} cr
                          </span>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {u.creditsSpent ?? 0} spent
                            {(u.verifiedPurchasedCredits ?? 0) > 0
                              ? ` · +${u.verifiedPurchasedCredits} Selar`
                              : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top">
                          <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                            {u.reputationScore ?? 0} pts
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 mt-0.5">
                            <Flame className="w-3 h-3 text-amber-500" aria-hidden="true" />
                            <span>
                              {u.currentStreak ?? 0}d · {u.reputationTier || 'Apprentice'}
                            </span>
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                          <p>
                            Cases: {u.casesTriedCount ?? 0} tried · {u.casesSolvedCount ?? 0} solved ·{' '}
                            {u.casesPassedCount ?? 0} pass
                            {u.casesAvgScore != null ? ` (${u.casesAvgScore}%)` : ''}
                          </p>
                          <p className="mt-0.5">
                            Tests: {u.testsTriedCount ?? 0} tried · {u.testsCompletedCount ?? 0} done ·{' '}
                            {u.testsPassedCount ?? 0} pass
                            {u.testsAvgScore != null ? ` (${u.testsAvgScore}%)` : ''}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Modules: {u.modulesStartedCount ?? u.modules?.length ?? 0} started ·{' '}
                            {u.modulesCompletedCount ?? 0} done · Quiz {u.modulesQuizPassedCount ?? 0}/
                            {u.modulesQuizTriedCount ?? 0} · Drugs {u.drugQuizzesCount ?? 0}
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditor(u)}
                              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                                isSelected
                                  ? 'bg-slate-800 dark:bg-slate-700 text-white'
                                  : 'bg-teal-700 hover:bg-teal-800 text-white'
                              }`}
                            >
                              {isSelected ? 'Close' : 'Edit'}
                            </button>
                            {!isSelf &&
                              (confirmDeleteId === u.id ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={deletingId === u.id}
                                    onClick={() => void handleConfirmDelete(u)}
                                    className="min-h-[34px] px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                                  >
                                    {deletingId === u.id ? 'Deleting...' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  aria-label={`Delete ${u.email || u.id}`}
                                  onClick={() => setConfirmDeleteId(u.id)}
                                  className="min-h-[34px] px-2.5 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-[#F6F8F8]/60 dark:bg-slate-950/50 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-mono tabular-nums">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, users.length)} of {users.length}
                </span>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Prev</span>
                  </button>
                  <span className="px-2 font-mono tabular-nums">
                    Page {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
