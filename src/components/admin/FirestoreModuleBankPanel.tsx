import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  signInFirebaseAdminWithGoogle,
  signOutFirebase,
  subscribeFirebaseAuth,
} from '../../lib/firebase';
import {
  loadFirestoreCurriculumSnapshot,
  syncModulesToFirestore,
  verifyCurrentFirebaseAdmin,
  type FirestoreCurriculumSnapshot,
} from '../../services/firestoreModulesService';
import type { AdminLearningModule } from '../../types/medpilot';

interface FirestoreModuleBankPanelProps {
  modulesList?: ReadonlyArray<AdminLearningModule>;
  refreshKey?: number;
  compact?: boolean;
  onSnapshotChange?: (snapshot: FirestoreCurriculumSnapshot | null) => void;
  onNotice?: (message: string) => void;
  onError?: (message: string) => void;
}

export function FirestoreModuleBankPanel({
  modulesList = [],
  refreshKey = 0,
  compact = false,
  onSnapshotChange,
  onNotice,
  onError,
}: FirestoreModuleBankPanelProps) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [snapshot, setSnapshot] = useState<FirestoreCurriculumSnapshot | null>(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{
    completed: number;
    total: number;
    phase: string;
  } | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);

  const onSnapshotChangeRef = useRef(onSnapshotChange);
  onSnapshotChangeRef.current = onSnapshotChange;
  const onNoticeRef = useRef(onNotice);
  onNoticeRef.current = onNotice;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const refreshSeqRef = useRef(0);

  useEffect(() => {
    const unsub = subscribeFirebaseAuth((user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setIsFirebaseAdmin(false);
        setCheckingAdmin(false);
        setLoadingSnapshot(false);
        setSnapshot(null);
        onSnapshotChangeRef.current?.(null);
      }
    });
    return unsub;
  }, []);

  const refreshFirestoreBank = useCallback(async () => {
    if (!authReady || !firebaseUser) return;
    const seq = ++refreshSeqRef.current;
    setCheckingAdmin(true);
    setPanelError(null);
    try {
      const adminStatus = await verifyCurrentFirebaseAdmin();
      if (seq !== refreshSeqRef.current) return;
      setIsFirebaseAdmin(adminStatus.isAdmin);
      setCheckingAdmin(false);
      if (!adminStatus.isAdmin) {
        setSnapshot(null);
        onSnapshotChangeRef.current?.(null);
        return;
      }

      setLoadingSnapshot(true);
      const nextSnap = await Promise.race([
        loadFirestoreCurriculumSnapshot(),
        new Promise<never>((_, reject) =>
          setTimeout(
            () =>
              reject(
                new Error(
                  'Timed out reading Firestore modules. Check your connection and tap Refresh to retry.',
                ),
              ),
            20_000,
          ),
        ),
      ]);
      if (seq !== refreshSeqRef.current) return;
      setSnapshot(nextSnap);
      onSnapshotChangeRef.current?.(nextSnap);
    } catch (err) {
      if (seq !== refreshSeqRef.current) return;
      const msg =
        err instanceof Error ? err.message : 'Unable to read curriculum modules from Firestore.';
      setPanelError(msg);
      onErrorRef.current?.(msg);
    } finally {
      if (seq === refreshSeqRef.current) {
        setCheckingAdmin(false);
        setLoadingSnapshot(false);
      }
    }
  }, [authReady, firebaseUser]);

  const firebaseUid = firebaseUser?.uid ?? null;
  const firebaseEmailVerified = firebaseUser?.emailVerified ?? false;

  useEffect(() => {
    if (authReady && firebaseUid) {
      void refreshFirestoreBank();
    }
  }, [authReady, firebaseUid, firebaseEmailVerified, refreshKey, refreshFirestoreBank]);

  const handleConnectGoogle = async () => {
    setAuthBusy(true);
    setPanelError(null);
    try {
      await signInFirebaseAdminWithGoogle();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Google sign-in for Firebase was cancelled or failed.';
      setPanelError(msg);
      onErrorRef.current?.(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSwitchAccount = async () => {
    setAuthBusy(true);
    setPanelError(null);
    try {
      await signOutFirebase();
      await signInFirebaseAdminWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to switch Google account.';
      setPanelError(msg);
      onErrorRef.current?.(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSyncModules = async (force = true) => {
    setSyncing(true);
    setPanelError(null);
    setSyncProgress({ completed: 0, total: 100, phase: 'Preparing 13 curriculum modules...' });
    try {
      const result = await syncModulesToFirestore({
        force,
        extraModules: modulesList,
        onProgress: (p) => setSyncProgress(p),
      });
      const updatedSnapshot = await loadFirestoreCurriculumSnapshot();
      setSnapshot(updatedSnapshot);
      onSnapshotChangeRef.current?.(updatedSnapshot);
      onNoticeRef.current?.(
        result.skipped
          ? `Firestore module bank already up to date (${result.moduleCount} modules · ${result.lessonCount} lessons).`
          : `Synced ${result.moduleCount} modules and ${result.lessonCount} lessons into Firestore.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to sync curriculum modules to Firestore.';
      setPanelError(msg);
      onErrorRef.current?.(msg);
    } finally {
      setSyncing(false);
      setSyncProgress(null);
    }
  };

  return (
    <div
      data-testid="firestore-module-bank-panel"
      className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 ${
        compact ? 'p-4' : 'p-4 sm:p-5'
      } space-y-3`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
              Firestore Curriculum Module Bank
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Stores all 13 bundled pharmacy &amp; clinical courses (plus custom{' '}
            <code className="font-mono text-[11px] bg-slate-200/70 dark:bg-slate-800 px-1 py-0.5 rounded">
              .md
            </code>{' '}
            uploads) in Firestore so AI can sample non-repetitive questions across every module.
          </p>
        </div>

        {firebaseUser && isFirebaseAdmin && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={syncing || loadingSnapshot}
              onClick={() => void refreshFirestoreBank()}
              className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 inline-flex items-center gap-1.5"
            >
              {loadingSnapshot ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Refresh</span>
            </button>

            <button
              type="button"
              data-testid="sync-firestore-modules-btn"
              disabled={syncing || loadingSnapshot}
              onClick={() => void handleSyncModules(true)}
              className="min-h-[34px] px-3 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              {syncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {syncing
                  ? 'Syncing...'
                  : snapshot && snapshot.modules.length > 0
                  ? 'Re-sync All Modules'
                  : 'Sync 13 Modules to Firestore'}
              </span>
            </button>
          </div>
        )}
      </div>

      {!authReady || checkingAdmin ? (
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700 dark:text-teal-400" aria-hidden="true" />
          <span>Checking Firebase Admin session...</span>
        </div>
      ) : !firebaseUser ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5">
          <p className="text-xs text-slate-700 dark:text-slate-300">
            Connect your verified administrator Google account (<span className="font-mono">anthonyteslajnr@gmail.com</span>) to sync and query modules in Firestore.
          </p>
          <button
            type="button"
            data-testid="firebase-admin-connect-btn"
            disabled={authBusy}
            onClick={() => void handleConnectGoogle()}
            className="min-h-[36px] px-3.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            {authBusy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Connect Google for Firestore</span>
          </button>
        </div>
      ) : !isFirebaseAdmin ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-200">
          <div>
            <p className="font-semibold">
              Signed in as {firebaseUser.email || firebaseUser.uid}
              {!firebaseUser.emailVerified ? ' (email unverified)' : ''}
            </p>
            <p className="mt-0.5 opacity-90">
              Firestore security rules restrict curriculum sync to the verified administrator account.
            </p>
          </div>
          <button
            type="button"
            disabled={authBusy}
            onClick={() => void handleSwitchAccount()}
            className="min-h-[34px] px-3 rounded-lg border border-amber-400 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs font-semibold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Switch Google Account</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Connected ({firebaseUser.email})</span>
            </span>

            {snapshot ? (
              <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                {snapshot.coverage.totalModules} modules · {snapshot.coverage.totalLessons} lessons ·{' '}
                {snapshot.coverage.unusedLessonsCount} unused topics left · Cycle #
                {snapshot.coverage.cycleNumber}
              </span>
            ) : loadingSnapshot ? (
              <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                <span>Loading module counts...</span>
              </span>
            ) : null}
          </div>

          {syncProgress && syncing && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono text-teal-800 dark:text-teal-300">
                <span>{syncProgress.phase}</span>
                <span>
                  {syncProgress.total > 0
                    ? `${Math.min(100, Math.round((syncProgress.completed / syncProgress.total) * 100))}%`
                    : ''}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-teal-600 transition-all duration-200"
                  style={{
                    width: `${
                      syncProgress.total > 0
                        ? Math.min(100, Math.round((syncProgress.completed / syncProgress.total) * 100))
                        : 10
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {snapshot && snapshot.modules.length === 0 && !syncing && (
            <div className="rounded-lg border border-teal-200 dark:border-teal-800/70 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-700 dark:text-slate-300">
              Firestore has 0 modules stored yet. Click <strong>Sync 13 Modules to Firestore</strong> above to store all bundled courses (~446 lessons) cleanly.
            </div>
          )}
        </div>
      )}

      {panelError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 px-3 py-2 text-xs text-red-900 dark:text-red-200 flex items-start gap-2"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-600 dark:text-red-400" aria-hidden="true" />
          <span className="break-words">{panelError}</span>
        </div>
      )}
    </div>
  );
}
