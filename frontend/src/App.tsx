import { createBrowserRouter, Navigate, RouterProvider, useLocation } from 'react-router-dom';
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
import { OrganizationSettingsPage } from './pages/OrganizationSettingsPage';
import { AssignmentsPage } from './pages/AssignmentsPage';
import { WorkshopBoardPage } from './pages/WorkshopBoardPage';
import { WorkshopOrderDetailPage } from './pages/WorkshopOrderDetailPage';

function ProtectedRoute({ children }: { children: JSX.Element }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return children;
}

function AdminRoute({ children }: { children: JSX.Element }) {
  const { isAdmin, isReception } = useAuth();
  if (!isAdmin) {
    return <Navigate to={isReception ? '/workshop' : '/'} replace />;
  }
  return children;
}

function AdminOrReceptionRoute({ children }: { children: JSX.Element }) {
  const { isAdmin, isReception } = useAuth();
  if (!isAdmin && !isReception) {
    return <Navigate to="/" replace />;
  }
  return children;
}

function FieldOpsRoute({ children }: { children: JSX.Element }) {
  const { isReception } = useAuth();
  if (isReception) {
    return <Navigate to="/workshop" replace />;
  }
  return children;
}

const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    element: (
      <ProtectedRoute>
        <Layout />
      </ProtectedRoute>
    ),
    children: [
      {
        path: '/',
        element: (
          <FieldOpsRoute>
            <DashboardPage />
          </FieldOpsRoute>
        ),
      },
      {
        path: '/assignments',
        element: (
          <FieldOpsRoute>
            <AssignmentsPage />
          </FieldOpsRoute>
        ),
      },
      {
        path: '/workshop',
        element: <WorkshopBoardPage />,
      },
      {
        path: '/workshop/:id',
        element: <WorkshopOrderDetailPage />,
      },
      {
        path: '/new',
        element: (
          <FieldOpsRoute>
            <NewServiceLogPage />
          </FieldOpsRoute>
        ),
      },
      {
        path: '/logs/:id',
        element: (
          <FieldOpsRoute>
            <LogDetailPage />
          </FieldOpsRoute>
        ),
      },
      {
        path: '/clients',
        element: (
          <AdminOrReceptionRoute>
            <ClientsPage />
          </AdminOrReceptionRoute>
        ),
      },
      {
        path: '/users',
        element: (
          <AdminRoute>
            <UsersPage />
          </AdminRoute>
        ),
      },
      {
        path: '/reports',
        element: (
          <AdminRoute>
            <ExecutiveReportsPage />
          </AdminRoute>
        ),
      },
      {
        path: '/organization',
        element: (
          <AdminRoute>
            <OrganizationSettingsPage />
          </AdminRoute>
        ),
      },
    ],
  },
  {
    path: '*',
    element: <Navigate to="/" replace />,
  },
]);

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SyncProvider>
          <RouterProvider router={router} />
        </SyncProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
