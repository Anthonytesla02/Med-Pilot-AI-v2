import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Eye, EyeOff, Loader2 } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { medPilotApi } from '../services/api';
import { SCHOOL_OPTIONS, type PublicRole } from '../types/medpilot';
import {
  ALLOWED_PUBLIC_ROLES,
  evaluatePasswordHints,
  resolvePostAuthDestination,
  validateSignIn,
  validateSignUp,
  type ValidationErrors,
} from '../utils/authValidation';

export function AuthPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'signup' ? 'signup' : 'signin';
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(initialMode);

  const { session, profile, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as {
    from?: string;
    recoveryToken?: string;
    authNoticeError?: string;
    authNoticeSuccess?: string;
  } | null;
  const fromPath = locationState?.from;

  // Recovery token from URL hash (#access_token=...&type=recovery)
  const [recoveryToken, setRecoveryToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  // Sign-In state
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPassword, setShowSignInPassword] = useState(false);

  // Sign-Up state
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<PublicRole>('student');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);
  const [school, setSchool] = useState<string>(SCHOOL_OPTIONS[0]);
  const [customSchool, setCustomSchool] = useState('');

  // Reset Password email
  const [resetEmail, setResetEmail] = useState('');

  const [errors, setErrors] = useState<ValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const paramMode = searchParams.get('mode');
    if (paramMode === 'signup' || paramMode === 'signin') {
      setMode(paramMode);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!locationState) return;
    if (locationState.recoveryToken) {
      setRecoveryToken(locationState.recoveryToken);
      setMode('reset');
      setSubmitError(null);
      setConfirmationMessage(null);
    } else if (locationState.authNoticeError) {
      setSubmitError(locationState.authNoticeError);
      setConfirmationMessage(null);
      setMode('signin');
    } else if (locationState.authNoticeSuccess) {
      setConfirmationMessage(locationState.authNoticeSuccess);
      setSubmitError(null);
      setMode('signin');
    }
  }, [locationState]);

  useEffect(() => {
    if (session && profile) {
      if (fromPath && fromPath !== '/auth') {
        navigate(fromPath, { replace: true });
      } else {
        navigate(profile.isAdmin ? '/admin' : '/chat', { replace: true });
      }
    }
  }, [session, profile, navigate, fromPath]);

  const switchMode = (next: 'signin' | 'signup' | 'reset') => {
    setMode(next);
    setErrors({});
    setSubmitError(null);
    setConfirmationMessage(null);
    if (next === 'signin' || next === 'signup') {
      setSearchParams({ mode: next });
    }
  };

  const handleSignInSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setConfirmationMessage(null);

    const validation = validateSignIn({ email: signInEmail, password: signInPassword });
    setErrors(validation.errors);
    if (!validation.valid) return;

    setIsSubmitting(true);
    try {
      const loadedProfile = await signIn(signInEmail, signInPassword);
      if (fromPath && fromPath !== '/auth') {
        navigate(fromPath, { replace: true });
      } else {
        navigate(loadedProfile.isAdmin ? '/admin' : '/chat', { replace: true });
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setConfirmationMessage(null);

    const validation = validateSignUp({
      fullName,
      role,
      email: signUpEmail,
      password: signUpPassword,
      school,
      customSchool,
    });
    setErrors(validation.errors);
    if (!validation.valid) return;

    setIsSubmitting(true);
    try {
      const loadedProfile = await signUp({
        fullName,
        role,
        email: signUpEmail,
        password: signUpPassword,
        school,
        customSchool,
      });

      navigate(resolvePostAuthDestination(loadedProfile, fromPath), { replace: true });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasswordResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setConfirmationMessage(null);
    setIsSubmitting(true);

    try {
      if (recoveryToken) {
        if (newPassword.length < 8) {
          setSubmitError('New password must be at least 8 characters.');
          setIsSubmitting(false);
          return;
        }
        await medPilotApi.updatePassword({ newPassword }, recoveryToken);
        setRecoveryToken(null);
        setNewPassword('');
        setConfirmationMessage('Password updated successfully. You can now sign in.');
        setMode('signin');
      } else {
        if (!resetEmail.trim()) {
          setSubmitError('Enter your account email address.');
          setIsSubmitting(false);
          return;
        }
        await medPilotApi.requestPasswordReset(
          resetEmail.trim(),
          `${window.location.origin}/auth`,
        );
        setConfirmationMessage(
          'If an account exists for that email, a password reset link has been sent.',
        );
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to process password reset.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const passwordHints = evaluatePasswordHints(signUpPassword);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="px-4 sm:px-6 h-16 flex items-center justify-between max-w-6xl w-full mx-auto">
        <Link
          to="/"
          className="inline-flex items-center gap-2 min-h-[44px] text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Home
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <aside className="hidden lg:flex lg:col-span-5 rounded-2xl bg-teal-900 text-white p-8 flex-col justify-between overflow-hidden">
            <div>
              <div className="flex items-center gap-2.5">
                <BrandMark className="w-9 h-9" />
                <span className="font-display font-bold text-xl tracking-tight">Med Pilot AI</span>
              </div>
              <h2 className="mt-8 font-display font-bold text-2xl leading-snug text-balance">
                Ghana Standard Treatment Guidelines clinical learning workspace
              </h2>
              <p className="mt-3 text-sm text-teal-100/90 leading-relaxed">
                Sign in with your institutional credentials to access STG-cited AI consultations, patient cases, and pharmacy practice modules.
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-teal-800 text-xs text-teal-100/80 space-y-2">
              <p>Supported institutions include Origin College, Pharma Trust, Senes College, Ghana Health Service Training School, and partner facilities.</p>
            </div>
          </aside>

          <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-8 shadow-sm">
            <div className="flex items-center gap-2.5 lg:hidden mb-5">
              <BrandMark className="w-8 h-8" />
              <span className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Med Pilot AI
              </span>
            </div>

            {/* Mode Switcher */}
            <div
              role="tablist"
              aria-label="Authentication Mode"
              className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => switchMode('signin')}
                className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                  mode === 'signin'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => switchMode('signup')}
                className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            {submitError && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/30 p-3.5 text-sm text-red-900 dark:text-red-200"
              >
                {submitError}
              </div>
            )}

            {confirmationMessage && (
              <div
                role="status"
                className="mt-5 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 text-sm text-emerald-900 dark:text-emerald-200"
              >
                {confirmationMessage}
              </div>
            )}

            {mode === 'signin' ? (
              <form onSubmit={handleSignInSubmit} noValidate className="mt-6 space-y-5">
                <div>
                  <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white">
                    Welcome back
                  </h1>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Sign in to continue your STG clinical training.
                  </p>
                </div>

                <div>
                  <label htmlFor="signin-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="signin-email"
                    type="email"
                    autoComplete="email"
                    value={signInEmail}
                    onChange={(e) => setSignInEmail(e.target.value)}
                    placeholder="name@institution.edu.gh"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  {errors.email && (
                    <p className="mt-1.5 text-xs text-red-700 dark:text-red-400">{errors.email}</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="signin-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="signin-password"
                      type={showSignInPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={signInPassword}
                      onChange={(e) => setSignInPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full min-h-[44px] pl-3.5 pr-12 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignInPassword((v) => !v)}
                      aria-label={showSignInPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      {showSignInPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="mt-1.5 text-xs text-red-700 dark:text-red-400">{errors.password}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  Sign In
                </button>

                <p className="text-center text-sm text-slate-600 dark:text-slate-400">
                  New to Med Pilot AI?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    Create an account
                  </button>
                </p>
              </form>
            ) : mode === 'signup' ? (
              <form onSubmit={handleSignUpSubmit} noValidate className="mt-6 space-y-4">
                <div>
                  <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white">
                    Create your learner account
                  </h1>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Register with your role and Ghanaian training institution.
                  </p>
                </div>

                <div>
                  <label htmlFor="signup-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ama Mensah"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  {errors.fullName && (
                    <p className="mt-1.5 text-xs text-red-700 dark:text-red-400">{errors.fullName}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="signup-role" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                      Role
                    </label>
                    <select
                      id="signup-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as PublicRole)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      {ALLOWED_PUBLIC_ROLES.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    {errors.role && (
                      <p className="mt-1.5 text-xs text-red-700 dark:text-red-400">{errors.role}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="signup-school" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                      School / Institution
                    </label>
                    <select
                      id="signup-school"
                      value={school}
                      onChange={(e) => setSchool(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      {SCHOOL_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    {errors.school && (
                      <p className="mt-1.5 text-xs text-red-700 dark:text-red-400">{errors.school}</p>
                    )}
                  </div>
                </div>

                {school === 'Other' && (
                  <div>
                    <label htmlFor="signup-custom-school" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                      Custom Institution Name
                    </label>
                    <input
                      id="signup-custom-school"
                      type="text"
                      value={customSchool}
                      onChange={(e) => setCustomSchool(e.target.value)}
                      placeholder="Enter your institution name"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    {errors.customSchool && (
                      <p className="mt-1.5 text-xs text-red-700 dark:text-red-400">{errors.customSchool}</p>
                    )}
                  </div>
                )}

                <div>
                  <label htmlFor="signup-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    value={signUpEmail}
                    onChange={(e) => setSignUpEmail(e.target.value)}
                    placeholder="name@institution.edu.gh"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  {errors.email && (
                    <p className="mt-1.5 text-xs text-red-700 dark:text-red-400">{errors.email}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="signup-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="signup-password"
                      type={showSignUpPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={signUpPassword}
                      onChange={(e) => setSignUpPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full min-h-[44px] pl-3.5 pr-12 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignUpPassword((v) => !v)}
                      aria-label={showSignUpPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      {showSignUpPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="mt-1.5 text-xs text-red-700 dark:text-red-400">{errors.password}</p>
                  )}
                  <ul className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-xs">
                    {passwordHints.map((hint) => (
                      <li
                        key={hint.id}
                        className={`inline-flex items-center gap-1.5 ${
                          hint.met
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{hint.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  Create Account
                </button>

                <p className="text-center text-sm text-slate-600 dark:text-slate-400">
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    Sign in
                  </button>
                </p>
              </form>
            ) : (
              <form onSubmit={handlePasswordResetSubmit} noValidate className="mt-6 space-y-5">
                <div>
                  <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white">
                    {recoveryToken ? 'Set a New Password' : 'Reset Your Password'}
                  </h1>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    {recoveryToken
                      ? 'Choose a new password (at least 8 characters) for your Med Pilot AI account.'
                      : 'Enter your registered email address to receive a password recovery link.'}
                  </p>
                </div>

                {recoveryToken ? (
                  <div>
                    <label htmlFor="reset-new-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                      New Password
                    </label>
                    <input
                      id="reset-new-password"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                ) : (
                  <div>
                    <label htmlFor="reset-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="reset-email"
                      type="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="name@institution.edu.gh"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  {recoveryToken ? 'Update Password' : 'Send Reset Link'}
                </button>

                <p className="text-center text-sm text-slate-600 dark:text-slate-400">
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    Return to Sign In
                  </button>
                </p>
              </form>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
