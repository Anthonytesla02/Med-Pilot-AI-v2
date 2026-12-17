import { Navigate, useLocation, Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { evaluateRouteAccess } from '../utils/routeGuards';
import { AppShellSkeleton } from './Skeleton';
import type { ReactNode } from 'react';

interface ProtectedRouteProps {
  children: ReactNode;
  requireAdmin?: boolean;
}

export function ProtectedRoute({ children, requireAdmin = false }: ProtectedRouteProps) {
  const { isLoading, session, profile } = useAuth();
  const location = useLocation();

  const decision = evaluateRouteAccess({
    isLoading,
    isAuthenticated: Boolean(session),
    requireAdmin,
    profile,
  });

  if (decision.status === 'loading') {
    return <AppShellSkeleton />;
  }

  if (decision.status === 'redirect_auth') {
    return <Navigate to="/auth" replace state={{ from: location.pathname + location.search }} />;
  }

  if (decision.status === 'deny_admin') {
    return (
      <div className="min-h-screen bg-[#F6F8F8] dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-slate-100">
            Administrator Access Denied
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Your account does not hold administrator privileges. Access to the Med Pilot AI administrative console is restricted.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/chat"
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium transition-colors"
            >
              Return to Chat
            </Link>
            <Link
              to="/profile"
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              View Profile
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
