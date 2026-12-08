/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { WorkspaceProvider } from './context/WorkspaceContext.tsx';
import { Shell } from './components/Shell.tsx';
import { ToastViewport } from './components/ui.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { AtlasChatPage } from './pages/AtlasChatPage.tsx';
import { EmployeesPage } from './pages/EmployeesPage.tsx';
import { ClientsPage } from './pages/ClientsPage.tsx';
import { ProjectsPage } from './pages/ProjectsPage.tsx';
import { StudioPage } from './pages/StudioPage.tsx';
import { FinancePage } from './pages/FinancePage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { OrderPage } from './pages/OrderPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { RegisterPage } from './pages/RegisterPage.tsx';
import { VerifyEmailPage } from './pages/VerifyEmailPage.tsx';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage.tsx';
import { ResetPasswordPage } from './pages/ResetPasswordPage.tsx';

const PUBLIC_AUTH_PATHS = new Set([
  '/login',
  '/register',
  '/signup',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
]);

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Agency overview · EditFlow AI',
  '/atlas': 'Chat with Atlas — AI Manager · EditFlow AI',
  '/login': 'Sign in · EditFlow AI',
  '/register': 'Create account · EditFlow AI',
  '/signup': 'Create account · EditFlow AI',
  '/verify-email': 'Verify email · EditFlow AI',
  '/forgot-password': 'Forgot password · EditFlow AI',
  '/reset-password': 'Reset password · EditFlow AI',
  '/employees': 'AI employees · EditFlow AI',
  '/clients': 'Client management · EditFlow AI',
  '/projects': 'Project management · EditFlow AI',
  '/studio': 'Editing studio · EditFlow AI',
  '/quality': 'Quality control · EditFlow AI',
  '/deliveries': 'Deliveries · EditFlow AI',
  '/finance': 'Agency finance · EditFlow AI',
  '/reports': 'Agency reports · EditFlow AI',
  '/settings': 'Workspace settings · EditFlow AI',
  '/order': 'Submit client order · EditFlow AI',
};

function RouterContent() {
  const { user, loading: authLoading, recoveryReady } = useAuth();
  const [pathname, setPathname] = useState(() => window.location.pathname || '/');
  const [loginFlash, setLoginFlash] = useState<string | null>(null);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (authLoading) return;

    if (recoveryReady && pathname !== '/reset-password') {
      window.history.replaceState({}, '', '/reset-password');
      setPathname('/reset-password');
      return;
    }

    if (!user && !PUBLIC_AUTH_PATHS.has(pathname)) {
      window.history.replaceState({}, '', '/login');
      setPathname('/login');
      return;
    }

    if (user && !user.emailVerified && pathname !== '/verify-email' && pathname !== '/reset-password') {
      window.history.replaceState({}, '', '/verify-email');
      setPathname('/verify-email');
      return;
    }

    if (
      user &&
      user.emailVerified &&
      !recoveryReady &&
      (pathname === '/login' ||
        pathname === '/register' ||
        pathname === '/signup' ||
        pathname === '/forgot-password')
    ) {
      window.history.replaceState({}, '', '/');
      setPathname('/');
    }
  }, [user, authLoading, recoveryReady, pathname]);

  useEffect(() => {
    document.title = ROUTE_TITLES[pathname] ?? 'EditFlow AI';
    window.scrollTo(0, 0);
  }, [pathname]);

  function navigate(path: string) {
    if (path !== '/login') {
      setLoginFlash(null);
    }
    setPathname(path);
  }

  if (authLoading) {
    return (
      <div className="login-page items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-xs text-[var(--muted-foreground)]">
          <LoaderCircle size={24} className="animate-spin text-[var(--primary)]" />
          <span>Loading EditFlow AI…</span>
        </div>
      </div>
    );
  }

  if (pathname === '/reset-password' || recoveryReady) {
    return (
      <ResetPasswordPage
        onNavigate={navigate}
        onResetComplete={(msg) => setLoginFlash(msg)}
      />
    );
  }

  if (pathname === '/verify-email') {
    return <VerifyEmailPage onNavigate={navigate} />;
  }

  if (!user) {
    switch (pathname) {
      case '/register':
      case '/signup':
        return <RegisterPage onNavigate={navigate} />;
      case '/forgot-password':
        return <ForgotPasswordPage onNavigate={navigate} />;
      case '/login':
      default:
        return <LoginPage onNavigate={navigate} flashMessage={loginFlash} />;
    }
  }

  if (!user.emailVerified) {
    return <VerifyEmailPage onNavigate={navigate} />;
  }

  function renderPage() {
    switch (pathname) {
      case '/':
        return <DashboardPage onNavigate={navigate} />;
      case '/atlas':
        return <AtlasChatPage />;
      case '/employees':
        return <EmployeesPage />;
      case '/clients':
        return <ClientsPage onNavigate={navigate} />;
      case '/projects':
        return <ProjectsPage mode="all" />;
      case '/quality':
        return <ProjectsPage mode="quality" />;
      case '/deliveries':
        return <ProjectsPage mode="delivery" />;
      case '/studio':
        return <StudioPage />;
      case '/finance':
        return <FinancePage onNavigate={navigate} />;
      case '/reports':
        return <ReportsPage />;
      case '/settings':
        return <SettingsPage />;
      case '/order':
        return <OrderPage />;
      default:
        return <DashboardPage onNavigate={navigate} />;
    }
  }

  return (
    <Shell pathname={pathname} onNavigate={navigate}>
      {renderPage()}
    </Shell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WorkspaceProvider>
        <RouterContent />
        <ToastViewport />
      </WorkspaceProvider>
    </AuthProvider>
  );
}
