import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { markPendingSignupOnboarding } from '../context/OnboardingContext';
import { buildConfirmationNoticeMessage, parseAuthCallbackHash } from '../utils/authHash';

export function AuthHashRedirectHandler() {
  const { acceptExternalSession } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isCompleting, setIsCompleting] = useState(false);
  const handledHashesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const rawHash = window.location.hash || location.hash;
    if (!rawHash) return;

    const parsed = parseAuthCallbackHash(rawHash);
    if (!parsed) return;

    if (handledHashesRef.current.has(rawHash)) return;
    handledHashesRef.current.add(rawHash);

    // Immediately strip sensitive tokens/errors from browser URL & history
    const cleanUrl = `${window.location.pathname}${window.location.search}`;
    window.history.replaceState(null, '', cleanUrl);

    if (parsed.error) {
      navigate('/auth?mode=signin', {
        replace: true,
        state: { authNoticeError: parsed.error.description },
      });
      return;
    }

    if (parsed.type === 'recovery' && parsed.accessToken) {
      navigate('/auth', {
        replace: true,
        state: { recoveryToken: parsed.accessToken },
      });
      return;
    }

    if (parsed.session) {
      let active = true;
      setIsCompleting(true);
      acceptExternalSession(parsed.session, {
        isSignupConfirmation: parsed.type === 'signup',
      })
        .then((loadedProfile) => {
          if (!active) return;
          navigate(loadedProfile.isAdmin ? '/admin' : '/chat', { replace: true });
        })
        .catch((err) => {
          if (!active) return;
          if (parsed.type === 'signup') {
            markPendingSignupOnboarding({ confirmedViaHash: true });
            navigate('/auth?mode=signin', {
              replace: true,
              state: {
                authNoticeSuccess:
                  'Account ready. Sign in with your email and password to open your dashboard.',
              },
            });
          } else {
            navigate('/auth?mode=signin', {
              replace: true,
              state: {
                authNoticeError:
                  err instanceof Error
                    ? err.message
                    : 'Your session could not be restored. Please sign in.',
              },
            });
          }
        })
        .finally(() => {
          if (active) setIsCompleting(false);
        });

      return () => {
        active = false;
      };
    }

    if (parsed.accessToken) {
      if (parsed.type === 'signup') {
        markPendingSignupOnboarding({ confirmedViaHash: true });
      }
      navigate('/auth?mode=signin', {
        replace: true,
        state: { authNoticeSuccess: buildConfirmationNoticeMessage(parsed) },
      });
    }
  }, [location.hash, location.pathname, acceptExternalSession, navigate]);

  if (!isCompleting) return null;

  return (
    <div
      data-testid="auth-callback-loader"
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#F6F8F8]/95 dark:bg-slate-950/95 backdrop-blur-xs px-4"
    >
      <Loader2 className="w-8 h-8 animate-spin text-teal-700 dark:text-teal-400" aria-hidden="true" />
      <p className="mt-3 font-display font-semibold text-base text-slate-900 dark:text-white">
        Signing you in...
      </p>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        Taking you to your Med Pilot AI dashboard.
      </p>
    </div>
  );
}
