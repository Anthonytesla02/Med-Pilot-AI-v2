import type { UserProfile } from '../types/medpilot';

export type BottomNavKey = 'chat' | 'modules' | 'cases' | 'tests' | 'profile';

export interface RouteMeta {
  title: string;
  activeTab: BottomNavKey | null;
}

const ROUTE_META_MAP: Record<string, RouteMeta> = {
  '/chat': { title: 'STG Clinical Chat', activeTab: 'chat' },
  '/modules': { title: 'Learning Modules', activeTab: 'modules' },
  '/cases': { title: 'Pharmacy Cases', activeTab: 'cases' },
  '/tests': { title: 'Practice Tests', activeTab: 'tests' },
  '/mcq-practice': { title: 'Practice Tests', activeTab: 'tests' },
  '/module-viewer': { title: 'Learning Module', activeTab: 'modules' },
  '/module-quiz': { title: 'Module Quiz', activeTab: 'modules' },
  '/drug-practice': { title: 'Drug Practice', activeTab: 'tests' },
  '/profile': { title: 'Profile & Credits', activeTab: 'profile' },
  '/payment-callback': { title: 'Payment Verification', activeTab: 'profile' },
  '/admin': { title: 'Administrator Console', activeTab: null },
};

export function resolveAuthenticatedRouteMeta(pathname: string): RouteMeta {
  if (ROUTE_META_MAP[pathname]) {
    return ROUTE_META_MAP[pathname];
  }
  const matchedPrefix = Object.keys(ROUTE_META_MAP).find((prefix) => pathname.startsWith(`${prefix}/`));
  if (matchedPrefix) {
    return ROUTE_META_MAP[matchedPrefix];
  }
  return { title: 'Med Pilot AI', activeTab: null };
}

export type AccessDecision =
  | { status: 'allow' }
  | { status: 'loading' }
  | { status: 'redirect_auth' }
  | { status: 'deny_admin' };

export function evaluateRouteAccess(params: {
  isLoading: boolean;
  isAuthenticated: boolean;
  requireAdmin?: boolean;
  profile: UserProfile | null;
}): AccessDecision {
  if (params.isLoading) {
    return { status: 'loading' };
  }
  if (!params.isAuthenticated) {
    return { status: 'redirect_auth' };
  }
  if (params.requireAdmin) {
    const hasAdmin =
      Boolean(params.profile?.isAdmin) ||
      params.profile?.role === 'admin' ||
      Boolean(params.profile?.roles?.includes('admin'));
    if (!hasAdmin) {
      return { status: 'deny_admin' };
    }
  }
  return { status: 'allow' };
}
