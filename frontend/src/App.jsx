import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { AuthProvider } from './context/AuthProvider';
import { AppShell } from './components/layout/AppShell';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { GroupsPage } from './pages/GroupsPage';
import { PreviousTripsPage } from './pages/PreviousTripsPage';
import { CreateGroupPage } from './pages/CreateGroupPage';
import { GroupDetailsPage } from './pages/GroupDetailsPage';
import { GroupExpensesPage } from './pages/GroupExpensesPage';
import { AddExpensePage } from './pages/AddExpensePage';
import { ExpenseDetailsPage } from './pages/ExpenseDetailsPage';
import { SplitBreakdownPage } from './pages/SplitBreakdownPage';
import { BalancesPage } from './pages/BalancesPage';
import { SettlementsPage } from './pages/SettlementsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ProfilePage } from './pages/ProfilePage';

function ProtectedShell() {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Navigate to="/auth" replace />;
  return <AppShell />;
}

function PublicOnlyAuth() {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) return <Navigate to="/" replace />;
  return <AuthPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/auth" element={<PublicOnlyAuth />} />

          <Route element={<ProtectedShell />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/groups" element={<GroupsPage />} />
            <Route path="/previous-trips" element={<PreviousTripsPage />} />
            <Route path="/groups/new" element={<CreateGroupPage />} />
            <Route path="/groups/:groupId" element={<GroupDetailsPage />} />
            <Route path="/groups/:groupId/expenses" element={<GroupExpensesPage />} />
            <Route path="/expenses/new" element={<AddExpensePage />} />
            <Route path="/expenses/:expenseId" element={<ExpenseDetailsPage />} />
            <Route path="/expenses/:expenseId/edit" element={<AddExpensePage />} />
            <Route path="/expenses/:expenseId/split" element={<SplitBreakdownPage />} />
            <Route path="/balances" element={<BalancesPage />} />
            <Route path="/settlements" element={<SettlementsPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
