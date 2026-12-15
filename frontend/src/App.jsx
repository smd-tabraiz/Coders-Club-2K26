import { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';

// Layout & Route Guards
const DashboardLayout = lazy(() => import('./components/layout/DashboardLayout'));
import ProtectedRoute from './components/common/ProtectedRoute';
import GuestRoute from './components/common/GuestRoute';
import MaintenanceGate from './components/common/MaintenanceGate';
import Spinner from './components/ui/Spinner';
import { useAuth } from './context/AuthContext';

// Public (eager for instant initial load on /)
import Landing from './pages/public/Landing';

// Auth (lazy-loaded)
const Login = lazy(() => import('./pages/auth/Login'));
const Register = lazy(() => import('./pages/auth/Register'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'));

// SuperAdmin & Admin CMS / User Control (lazy-loaded)
const SuperAdminDashboard = lazy(() => import('./pages/superadmin/SuperAdminDashboard'));
const UserManagement = lazy(() => import('./pages/superadmin/UserManagement'));
const SystemSettings = lazy(() => import('./pages/superadmin/SystemSettings'));

// Admin (lazy-loaded)
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const CreateEvent = lazy(() => import('./pages/admin/CreateEvent'));
const AdminEvents = lazy(() => import('./pages/admin/AdminEvents'));
const AdminRegistrations = lazy(() => import('./pages/admin/AdminRegistrations'));
const VenueAllocation = lazy(() => import('./pages/admin/VenueAllocation'));
const LandingPages = lazy(() => import('./pages/admin/LandingPages'));
const AdminNotifications = lazy(() => import('./pages/admin/AdminNotifications'));
const ContactMessages = lazy(() => import('./pages/admin/ContactMessages'));
const CertificateManagement = lazy(() => import('./pages/admin/CertificateManagement'));
const AddAdmin = lazy(() => import('./pages/admin/AddAdmin'));

// Club Member (lazy-loaded)
const MemberDashboard = lazy(() => import('./pages/member/MemberDashboard'));
const MemberEvents = lazy(() => import('./pages/member/MemberEvents'));
const MemberRegistrations = lazy(() => import('./pages/member/MemberRegistrations'));

// Student (lazy-loaded)
const StudentDashboard = lazy(() => import('./pages/student/StudentDashboard'));
const MyRegistrations = lazy(() => import('./pages/student/MyRegistrations'));

// Shared Dashboard Pages (lazy-loaded)
const Events = lazy(() => import('./pages/shared/Events'));
const EventDetail = lazy(() => import('./pages/shared/EventDetail'));
const EventRegister = lazy(() => import('./pages/shared/EventRegister'));
const Teams = lazy(() => import('./pages/shared/Teams'));
const TeamBatch = lazy(() => import('./pages/shared/TeamBatch'));
const Gallery = lazy(() => import('./pages/shared/Gallery'));
const Analytics = lazy(() => import('./pages/shared/Analytics'));
const Notifications = lazy(() => import('./pages/shared/Notifications'));
const Search = lazy(() => import('./pages/shared/Search'));
const Profile = lazy(() => import('./pages/shared/Profile'));
const Contact = lazy(() => import('./pages/shared/Contact'));
const MyQueries = lazy(() => import('./pages/shared/MyQueries'));
const Leaderboard = lazy(() => import('./pages/shared/Leaderboard'));
const MyCertificates = lazy(() => import('./pages/shared/MyCertificates'));

const LoadingFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
    <Spinner size="lg" />
  </div>
);

const RoleHomeRouter = () => {
  const { user } = useAuth();
  const role = user?.role || 'student';
  if (role === 'superadmin') return <SuperAdminDashboard />;
  if (role === 'admin') return <AdminDashboard />;
  if (role === 'member') return <MemberDashboard />;
  return <StudentDashboard />;
};

function App() {
  return (
    <Router>
      <MaintenanceGate>
        <Suspense fallback={<LoadingFallback />}>
        <Routes>
          {/* Public */}
          <Route path="/" element={<Landing />} />

          {/* Guest-only auth pages */}
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password/:token" element={<ResetPassword />} />
          </Route>

          {/* Protected: All authenticated roles */}
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<DashboardLayout />}>
              {/* Role-specific home */}
              <Route index element={<RoleHomeRouter />} />

              {/* Shared pages */}
              <Route path="profile" element={<Profile />} />
              <Route path="my-certificates" element={<MyCertificates />} />
              <Route path="gallery" element={<Gallery />} />
              <Route path="search" element={<Search />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="contact" element={<Contact />} />
              <Route path="my-queries" element={<MyQueries />} />
              <Route path="leaderboard" element={<Leaderboard />} />
              <Route path="events" element={<Events />} />
              <Route path="events/:id" element={<EventDetail />} />
              <Route path="events/:id/register" element={<EventRegister />} />
              <Route path="teams" element={<Teams />} />
              <Route path="teams/:teamId/batch" element={<TeamBatch />} />

              {/* Student-only */}
              <Route element={<ProtectedRoute roles={['student']} />}>
                <Route path="my-registrations" element={<MyRegistrations />} />
              </Route>

              {/* Club Member-only (isolated read-only pages) */}
              <Route element={<ProtectedRoute roles={['member']} />}>
                <Route path="member/events" element={<MemberEvents />} />
                <Route path="member/registrations" element={<MemberRegistrations />} />
              </Route>

              {/* Analytics (SuperAdmin, Admin, Member) */}
              <Route element={<ProtectedRoute roles={['superadmin', 'admin', 'member']} />}>
                <Route path="analytics" element={<Analytics />} />
              </Route>

              {/* Admin + SuperAdmin — full CMS, users, certificates, events & settings */}
              <Route element={<ProtectedRoute roles={['admin', 'superadmin']} />}>
                <Route path="admin/events" element={<AdminEvents />} />
                <Route path="admin/registrations" element={<AdminRegistrations />} />
                <Route path="admin/venue-allocation" element={<VenueAllocation />} />
                <Route path="admin/landing-pages" element={<LandingPages />} />
                <Route path="events/create" element={<CreateEvent />} />
                <Route path="events/:id/edit" element={<CreateEvent />} />
                <Route path="admin/add-admin" element={<AddAdmin />} />
                <Route path="admin/notifications" element={<AdminNotifications />} />
                <Route path="admin/messages" element={<ContactMessages />} />
                <Route path="admin/users" element={<UserManagement />} />
                <Route path="admin/certificates" element={<CertificateManagement />} />
                <Route path="admin/settings" element={<SystemSettings />} />
                <Route path="superadmin/users" element={<UserManagement />} />
                <Route path="superadmin/certificates" element={<CertificateManagement />} />
                <Route path="superadmin/settings" element={<SystemSettings />} />
              </Route>
            </Route>
          </Route>

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </MaintenanceGate>
    </Router>
  );
}

export default App;
