import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/layout/AppShell';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { GroupsPage } from './pages/GroupsPage';
import { ScreenBlueprintPage } from './pages/ScreenBlueprintPage';

function ProtectedShell() {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Navigate to="/auth" replace />;
  return <AppShell />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />

          <Route element={<ProtectedShell />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/groups" element={<GroupsPage />} />

            <Route
              path="/groups/new"
              element={
                <ScreenBlueprintPage
                  screenNumber={4}
                  title="Create Group"
                  subtitle="Set up a shared group for trips, roommates, friends, or events."
                  endpoint="POST /api/groups"
                  components={['PageHeader', 'MemberSelector', 'CategoryChips', 'ErrorBanner']}
                  nextActions={[
                    'Add group name input and category selector (Trips, Home, Friends, Events).',
                    'Allow adding/removing initial members by email or contact list.',
                    'Submit to trackbuddyApi.createGroup() and redirect to /groups/:groupId.',
                  ]}
                />
              }
            />
            <Route
              path="/groups/:groupId"
              element={
                <ScreenBlueprintPage
                  screenNumber={5}
                  title="Group Details"
                  subtitle="View member contributions, net group balances, and recent expenses."
                  endpoint="GET /api/groups/:groupId"
                  components={['StatCard', 'Badge', 'MemberList', 'EmptyState']}
                  nextActions={[
                    'Display group header with member avatars and add/remove member controls.',
                    'Show per-member contribution vs. fair share.',
                    'Link directly to /expenses/new?groupId=... and /groups/:groupId/expenses.',
                  ]}
                />
              }
            />
            <Route
              path="/groups/:groupId/expenses"
              element={
                <ScreenBlueprintPage
                  screenNumber={6}
                  title="Group Expense History"
                  subtitle="Search and filter every shared bill recorded in this group."
                  endpoint="GET /api/groups/:groupId/expenses"
                  components={['PageHeader', 'Badge', 'FilterBar', 'EmptyState']}
                  nextActions={[
                    'Add search, category filter, payer filter, and date range filter.',
                    'Render each expense row with edit/delete actions and link to /expenses/:expenseId.',
                  ]}
                />
              }
            />
            <Route
              path="/expenses/new"
              element={
                <ScreenBlueprintPage
                  screenNumber={7}
                  title="Add Expense"
                  subtitle="Minimal-step shared expense creation with live split preview."
                  endpoint="POST /api/groups/:groupId/expenses + POST /api/splits/preview"
                  components={['SplitSelector', 'computeSplitPreview()', 'MemberToggleList']}
                  nextActions={[
                    'Amount, title, payer, date, and category inputs.',
                    'Member checkboxes to exclude specific participants.',
                    'Equal / Custom Amount / Percentage split tabs powered by utils/money.js.',
                  ]}
                />
              }
            />
            <Route
              path="/expenses/:expenseId"
              element={
                <ScreenBlueprintPage
                  screenNumber={8}
                  title="Expense Details"
                  subtitle="Inspect who paid, participating members, and edit or delete the bill."
                  endpoint="GET/PATCH/DELETE /api/expenses/:expenseId"
                  components={['PageHeader', 'Badge', 'SplitBreakdownLink']}
                  nextActions={[
                    'Show full metadata (payer, date, category, description).',
                    'Link to /expenses/:expenseId/split for per-member breakdown.',
                    'Add edit and delete confirmation (<dialog> modal).',
                  ]}
                />
              }
            />
            <Route
              path="/expenses/:expenseId/split"
              element={
                <ScreenBlueprintPage
                  screenNumber={9}
                  title="Split Breakdown"
                  subtitle="Transparent per-member math showing exact shares and exclusions."
                  endpoint="GET /api/expenses/:expenseId/splits"
                  components={['Badge', 'computeSplitPreview()', 'ProgressBar']}
                  nextActions={[
                    'Show payer credit vs. each member share in integer-formatted currency.',
                    'Clearly highlight excluded members and penny remainder allocation.',
                  ]}
                />
              }
            />
            <Route
              path="/balances"
              element={
                <ScreenBlueprintPage
                  screenNumber={10}
                  title="Balances / Who Owes Whom"
                  subtitle="Compare raw member debts with the C++ min-transaction settlement plan."
                  endpoint="GET /api/groups/:groupId/balances"
                  components={['StatCard', 'Badge', 'SettlementRecommendationCard']}
                  nextActions={[
                    'Add toggle between Raw Pairwise Debts and Simplified Min-Transactions.',
                    'Explain why each balance exists (sum paid - sum owed).',
                    'Provide one-click "Settle Now" action.',
                  ]}
                />
              }
            />
            <Route
              path="/settlements"
              element={
                <ScreenBlueprintPage
                  screenNumber={11}
                  title="Settlement History"
                  subtitle="Record outgoing/incoming repayments and review settled history."
                  endpoint="GET/POST /api/groups/:groupId/settlements"
                  components={['PageHeader', 'Badge', 'EmptyState', 'SettlementModal']}
                  nextActions={[
                    'Show pending recommended settlements with "Mark as Settled" button.',
                    'Render chronological settlement log with payer, receiver, amount, and date.',
                  ]}
                />
              }
            />
            <Route
              path="/analytics"
              element={
                <ScreenBlueprintPage
                  screenNumber={12}
                  title="Analytics Dashboard"
                  subtitle="Monthly expenditure, category split, and member spending trends."
                  endpoint="GET /api/analytics"
                  components={['Recharts BarChart / PieChart / AreaChart', 'StatCard']}
                  nextActions={[
                    'Monthly spending trend chart.',
                    'Category-wise expenditure breakdown.',
                    'Individual member & group spending comparison.',
                  ]}
                />
              }
            />
            <Route
              path="/profile"
              element={
                <ScreenBlueprintPage
                  screenNumber={13}
                  title="User Profile & Settings"
                  subtitle="Manage account info, default currency, and notification settings."
                  endpoint="GET/PATCH /api/users/me"
                  components={['PageHeader', 'ErrorBanner', 'AuthContext']}
                  nextActions={[
                    'Editable display name, email, and preferred currency selector.',
                    'Password update form using post-interaction validation.',
                  ]}
                />
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
