import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { GroupsPage } from './pages/GroupsPage';
import { GroupPage } from './pages/GroupPage';
import { ExpensePage } from './pages/ExpensePage';
import { BalancesPage } from './pages/BalancesPage';
import { SettlementsPage } from './pages/SettlementsPage';
import { ProfilePage } from './pages/ProfilePage';
import { InviteAcceptPage } from './pages/InviteAcceptPage';

function AppRoute({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route path="/" element={<AppRoute><DashboardPage /></AppRoute>} />
          <Route path="/groups" element={<AppRoute><GroupsPage /></AppRoute>} />
          <Route path="/groups/:id" element={<AppRoute><GroupPage /></AppRoute>} />
          <Route
            path="/groups/:id/expenses/:expenseId"
            element={<AppRoute><ExpensePage /></AppRoute>}
          />
          <Route path="/balances" element={<AppRoute><BalancesPage /></AppRoute>} />
          <Route path="/settlements" element={<AppRoute><SettlementsPage /></AppRoute>} />
          <Route path="/profile" element={<AppRoute><ProfilePage /></AppRoute>} />

          <Route
            path="/invite/:token"
            element={
              <ProtectedRoute>
                <InviteAcceptPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
