import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  MedPilotApiError,
  loadStoredSession,
  medPilotApi,
  persistExternalSessionCookie,
  registerSessionLifecycleHandlers,
  restoreSessionFromCookie,
  saveStoredSession,
} from '../services/api';
import { markPendingSignupOnboarding } from './OnboardingContext';
import type { AuthSession, PublicRole, UserProfile } from '../types/medpilot';

interface SignUpParams {
  fullName: string;
  role: PublicRole;
  email: string;
  password: string;
  school: string;
  customSchool?: string;
}

interface AuthContextValue {
  isLoading: boolean;
  session: AuthSession | null;
  profile: UserProfile | null;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<UserProfile>;
  signUp: (params: SignUpParams) => Promise<UserProfile>;
  acceptExternalSession: (
    nextSession: AuthSession,
    options?: { isSignupConfirmation?: boolean },
  ) => Promise<UserProfile>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<UserProfile | null>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => loadStoredSession());
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadBackendProfile = useCallback(async (activeSession: AuthSession | null): Promise<UserProfile | null> => {
    if (!activeSession) {
      setProfile(null);
      return null;
    }

    try {
      const loaded = await medPilotApi.getProfile();
      setProfile(loaded);
      setAuthError(null);
      if (loaded.isAdmin) {
        void medPilotApi.syncInitialPracticePapers({ userId: loaded.id }).catch(() => undefined);
        void medPilotApi.syncInitialCurriculumModules({ userId: loaded.id }).catch(() => undefined);
      }
      return loaded;
    } catch (err) {
      if (err instanceof MedPilotApiError && err.isSessionExpired) {
        saveStoredSession(null);
        setSession(null);
        setProfile(null);
        setAuthError('Your session expired. Please sign in again.');
        return null;
      }
      setAuthError(err instanceof Error ? err.message : 'Unable to load your profile.');
      return null;
    }
  }, []);

  useEffect(() => {
    registerSessionLifecycleHandlers({
      onExpired: () => {
        saveStoredSession(null);
        setSession(null);
        setProfile(null);
        setAuthError('Your session expired. Please sign in again.');
      },
      onRefreshed: (nextSession) => {
        setSession(nextSession);
      },
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const active = loadStoredSession() ?? (await restoreSessionFromCookie());
      if (cancelled) return;
      if (!active) {
        setSession(null);
        setIsLoading(false);
        return;
      }
      setSession(active);
      await loadBackendProfile(active);
    })().finally(() => {
      if (!cancelled) setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [loadBackendProfile]);

  const signIn = useCallback(async (email: string, password: string): Promise<UserProfile> => {
    setAuthError(null);
    const res = await medPilotApi.signIn({ email: email.trim(), password });
    if (!res.session?.accessToken) {
      throw new Error('Authentication completed without a session token.');
    }
    saveStoredSession(res.session);
    setSession(res.session);

    const loaded = await medPilotApi.getProfile();
    setProfile(loaded);
    if (loaded.isAdmin) {
      void medPilotApi.syncInitialPracticePapers({ userId: loaded.id }).catch(() => undefined);
      void medPilotApi.syncInitialCurriculumModules({ userId: loaded.id }).catch(() => undefined);
    }
    return loaded;
  }, []);

  const signUp = useCallback(
    async (params: SignUpParams): Promise<UserProfile> => {
      setAuthError(null);
      const res = await medPilotApi.signUp({
        email: params.email.trim(),
        password: params.password,
        fullName: params.fullName.trim(),
        role: params.role,
        schoolName: params.school,
        ...(params.school === 'Other' && params.customSchool?.trim()
          ? { customSchoolName: params.customSchool.trim() }
          : {}),
      });

      if (!res.session?.accessToken) {
        throw new Error('Account created, but no active session was returned. Please sign in.');
      }

      markPendingSignupOnboarding({ email: params.email });
      saveStoredSession(res.session);
      setSession(res.session);
      const loaded = await medPilotApi.getProfile();
      setProfile(loaded);
      return loaded;
    },
    [],
  );

  const acceptExternalSession = useCallback(
    async (
      nextSession: AuthSession,
      options?: { isSignupConfirmation?: boolean },
    ): Promise<UserProfile> => {
      setAuthError(null);
      saveStoredSession(nextSession);
      setSession(nextSession);
      void persistExternalSessionCookie(nextSession);
      if (options?.isSignupConfirmation) {
        markPendingSignupOnboarding({ confirmedViaHash: true });
      }
      try {
        const loaded = await medPilotApi.getProfile();
        setProfile(loaded);
        if (loaded.isAdmin) {
          void medPilotApi.syncInitialPracticePapers({ userId: loaded.id }).catch(() => undefined);
          void medPilotApi.syncInitialCurriculumModules({ userId: loaded.id }).catch(() => undefined);
        }
        return loaded;
      } catch (err) {
        saveStoredSession(null);
        void persistExternalSessionCookie(null);
        setSession(null);
        setProfile(null);
        throw err;
      }
    },
    [],
  );

  const signOut = useCallback(async () => {
    try {
      if (loadStoredSession()) {
        await medPilotApi.signOut();
      }
    } catch {
      // Clear local session regardless of remote revocation status
    } finally {
      saveStoredSession(null);
      setSession(null);
      setProfile(null);
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    return loadBackendProfile(loadStoredSession());
  }, [loadBackendProfile]);

  return (
    <AuthContext.Provider
      value={{
        isLoading,
        session,
        profile,
        authError,
        signIn,
        signUp,
        acceptExternalSession,
        signOut,
        refreshProfile,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
