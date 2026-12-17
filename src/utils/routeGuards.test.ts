import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRouteAccess, resolveAuthenticatedRouteMeta } from './routeGuards';
import type { UserProfile } from '../types/medpilot';

const studentProfile: UserProfile = {
  id: 'u1',
  email: 'student@example.com',
  fullName: 'Akosua Frimpong',
  role: 'student',
  roles: ['student'],
  isAdmin: false,
  schoolName: 'Origin College',
  credits: 10,
};

const adminProfile: UserProfile = {
  ...studentProfile,
  id: 'u2',
  role: 'admin',
  roles: ['admin'],
  isAdmin: true,
};

test('resolveAuthenticatedRouteMeta maps primary and sub-routes to bottom nav tabs', () => {
  assert.deepEqual(resolveAuthenticatedRouteMeta('/chat'), {
    title: 'STG Clinical Chat',
    activeTab: 'chat',
  });
  assert.deepEqual(resolveAuthenticatedRouteMeta('/modules'), {
    title: 'Learning Modules',
    activeTab: 'modules',
  });
  assert.deepEqual(resolveAuthenticatedRouteMeta('/tests'), {
    title: 'Practice Tests',
    activeTab: 'tests',
  });
  assert.deepEqual(resolveAuthenticatedRouteMeta('/mcq-practice'), {
    title: 'Practice Tests',
    activeTab: 'tests',
  });
  assert.deepEqual(resolveAuthenticatedRouteMeta('/module-viewer'), {
    title: 'Learning Module',
    activeTab: 'modules',
  });
  assert.deepEqual(resolveAuthenticatedRouteMeta('/module-quiz'), {
    title: 'Module Quiz',
    activeTab: 'modules',
  });
  assert.deepEqual(resolveAuthenticatedRouteMeta('/drug-practice'), {
    title: 'Drug Practice',
    activeTab: 'tests',
  });
  assert.deepEqual(resolveAuthenticatedRouteMeta('/payment-callback'), {
    title: 'Payment Verification',
    activeTab: 'profile',
  });
  assert.deepEqual(resolveAuthenticatedRouteMeta('/admin'), {
    title: 'Administrator Console',
    activeTab: null,
  });
});

test('evaluateRouteAccess enforces authentication and admin separation', () => {
  assert.equal(
    evaluateRouteAccess({ isLoading: true, isAuthenticated: false, profile: null }).status,
    'loading',
  );
  assert.equal(
    evaluateRouteAccess({ isLoading: false, isAuthenticated: false, profile: null }).status,
    'redirect_auth',
  );
  assert.equal(
    evaluateRouteAccess({ isLoading: false, isAuthenticated: true, profile: studentProfile }).status,
    'allow',
  );
  assert.equal(
    evaluateRouteAccess({
      isLoading: false,
      isAuthenticated: true,
      requireAdmin: true,
      profile: studentProfile,
    }).status,
    'deny_admin',
  );
  assert.equal(
    evaluateRouteAccess({
      isLoading: false,
      isAuthenticated: true,
      requireAdmin: true,
      profile: adminProfile,
    }).status,
    'allow',
  );
});
