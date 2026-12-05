import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SyncProvider } from './context/SyncContext';
import { ThemeProvider } from './context/ThemeContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { NewServiceLogPage } from './pages/NewServiceLogPage';
import { LogDetailPage } from './pages/LogDetailPage';
import { ClientsPage } from './pages/ClientsPage';
import { ExecutiveReportsPage } from './pages/ExecutiveReportsPage';
import { UsersPage } from './pages/UsersPage';
import { AssignmentsPage } from './pages/AssignmentsPage';

function ProtectedRoute({ children }: { children: JSX.Element }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function AdminRoute({ children }: { children: JSX.Element }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }
  return children;
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SyncProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                element={
                  <ProtectedRoute>
                    <Layout />
                  </ProtectedRoute>
                }
              >
                <Route path="/" element={<DashboardPage />} />
                <Route path="/assignments" element={<AssignmentsPage />} />
                <Route path="/new" element={<NewServiceLogPage />} />
                <Route path="/logs/:id" element={<LogDetailPage />} />
                <Route
                  path="/clients"
                  element={
                    <AdminRoute>
                      <ClientsPage />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/users"
                  element={
                    <AdminRoute>
                      <UsersPage />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/reports"
                  element={
                    <AdminRoute>
                      <ExecutiveReportsPage />
                    </AdminRoute>
                  }
                />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </SyncProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
