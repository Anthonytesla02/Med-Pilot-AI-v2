import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthHashRedirectHandler } from './components/AuthHashRedirectHandler';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { OnboardingProvider } from './context/OnboardingContext';
import { ReleaseNoticeProvider } from './context/ReleaseNoticeContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ReleaseNoticeModal } from './components/ReleaseNoticeModal';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { PricingPage } from './pages/PricingPage';
import { ChatPage } from './pages/ChatPage';
import { ModulesPage } from './pages/ModulesPage';
import { CasesPage } from './pages/CasesPage';
import { TestsHubPage } from './pages/TestsHubPage';
import { McqPracticePage } from './pages/McqPracticePage';
import { ModuleViewerPage } from './pages/ModuleViewerPage';
import { ModuleQuizPage } from './pages/ModuleQuizPage';
import { DrugPracticePage } from './pages/DrugPracticePage';
import { ProfilePage } from './pages/ProfilePage';
import { PaymentCallbackPage } from './pages/PaymentCallbackPage';
import { AdminPage } from './pages/AdminPage';
import { NotFoundPage } from './pages/NotFoundPage';

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AuthHashRedirectHandler />
            <ReleaseNoticeProvider>
              <OnboardingProvider>
                <ReleaseNoticeModal />
                <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/pricing" element={<PricingPage />} />

            {/* Authenticated Routes */}
            <Route
              path="/chat"
              element={
                <ProtectedRoute>
                  <ChatPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/modules"
              element={
                <ProtectedRoute>
                  <ModulesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/cases"
              element={
                <ProtectedRoute>
                  <CasesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/tests"
              element={
                <ProtectedRoute>
                  <TestsHubPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/mcq-practice"
              element={
                <ProtectedRoute>
                  <McqPracticePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/module-viewer"
              element={
                <ProtectedRoute>
                  <ModuleViewerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/module-quiz"
              element={
                <ProtectedRoute>
                  <ModuleQuizPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/drug-practice"
              element={
                <ProtectedRoute>
                  <DrugPracticePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/payment-callback"
              element={
                <ProtectedRoute>
                  <PaymentCallbackPage />
                </ProtectedRoute>
              }
            />

            {/* Admin Routes */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminPage initialTab="users" />
                </ProtectedRoute>
              }
            />

            {/* 404 Fallback */}
            <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </OnboardingProvider>
            </ReleaseNoticeProvider>
          </BrowserRouter>
        </AuthProvider>
    </ThemeProvider>
    </ErrorBoundary>
  );
}
