import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { AppShell } from './components/layout/AppShell';
import { Spinner } from './components/ui/Spinner';

// Landing/auth pages load eagerly — they're the first thing anyone sees,
// so there's nothing to gain from lazy-loading them.
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';

// Everything behind a login is lazy-loaded and role-gated anyway, so a
// customer's bundle never pays for admin/contractor code and vice versa.
const MessagesPage = lazy(() => import('./pages/MessagesPage'));
const TrustedContactsPage = lazy(() => import('./pages/TrustedContactsPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));

const CustomerOverviewPage = lazy(() => import('./pages/customer/OverviewPage'));
const CustomerBookingsPage = lazy(() => import('./pages/customer/BookingsPage'));
const NewBookingPage = lazy(() => import('./pages/customer/NewBookingPage'));
const BookingDetailPage = lazy(() => import('./pages/customer/BookingDetailPage'));
const MarketplacePage = lazy(() => import('./pages/customer/MarketplacePage'));
const CartPage = lazy(() => import('./pages/customer/CartPage'));
const OrdersPage = lazy(() => import('./pages/customer/OrdersPage'));
const OrderDetailPage = lazy(() => import('./pages/customer/OrderDetailPage'));

const WorkerOverviewPage = lazy(() => import('./pages/worker/WorkerOverviewPage'));
const WorkerJobsPage = lazy(() => import('./pages/worker/WorkerJobsPage'));
const WorkerJobDetailPage = lazy(() => import('./pages/worker/WorkerJobDetailPage'));
const WorkerProfilePage = lazy(() => import('./pages/worker/WorkerProfilePage'));
const SellerListingsPage = lazy(() => import('./pages/worker/SellerListingsPage'));
const SellerOrdersPage = lazy(() => import('./pages/worker/SellerOrdersPage'));

const ContractorOverviewPage = lazy(() => import('./pages/contractor/ContractorOverviewPage'));
const ContractorTeamPage = lazy(() => import('./pages/contractor/ContractorTeamPage'));
const ContractorAttendancePage = lazy(() => import('./pages/contractor/ContractorAttendancePage'));
const ContractorEquipmentPage = lazy(() => import('./pages/contractor/ContractorEquipmentPage'));
const ContractorPayrollPage = lazy(() => import('./pages/contractor/ContractorPayrollPage'));

const AdminOverviewPage = lazy(() => import('./pages/admin/AdminOverviewPage'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const AdminKycQueuePage = lazy(() => import('./pages/admin/AdminKycQueuePage'));
const AdminMarketplacePage = lazy(() => import('./pages/admin/AdminMarketplacePage'));
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage'));
const AdminSafetyPage = lazy(() => import('./pages/admin/AdminSafetyPage'));

function PageFallback() {
  return <Spinner className="min-h-[50vh]" />;
}

export default function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Customer */}
        <Route element={<ProtectedRoute allowedRoles={['CUSTOMER']} />}>
          <Route path="/app" element={<AppShell />}>
            <Route index element={<CustomerOverviewPage />} />
            <Route path="bookings" element={<CustomerBookingsPage />} />
            <Route path="bookings/:id" element={<BookingDetailPage />} />
            <Route path="book" element={<NewBookingPage />} />
            <Route path="marketplace" element={<MarketplacePage />} />
            <Route path="marketplace/cart" element={<CartPage />} />
            <Route path="marketplace/orders" element={<OrdersPage />} />
            <Route path="marketplace/orders/:id" element={<OrderDetailPage />} />
            <Route path="messages" element={<MessagesPage />} />
            <Route path="safety" element={<TrustedContactsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
          </Route>
        </Route>

        {/* Worker */}
        <Route element={<ProtectedRoute allowedRoles={['WORKER']} />}>
          <Route path="/worker" element={<AppShell />}>
            <Route index element={<WorkerOverviewPage />} />
            <Route path="jobs" element={<WorkerJobsPage />} />
            <Route path="jobs/:id" element={<WorkerJobDetailPage />} />
            <Route path="messages" element={<MessagesPage />} />
            <Route path="profile" element={<WorkerProfilePage />} />
            <Route path="listings" element={<SellerListingsPage />} />
            <Route path="selling-orders" element={<SellerOrdersPage />} />
            <Route path="safety" element={<TrustedContactsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
          </Route>
        </Route>

        {/* Contractor / Company / Labour Supplier */}
        <Route element={<ProtectedRoute allowedRoles={['CONTRACTOR', 'COMPANY', 'LABOUR_SUPPLIER']} />}>
          <Route path="/contractor" element={<AppShell />}>
            <Route index element={<ContractorOverviewPage />} />
            <Route path="team" element={<ContractorTeamPage />} />
            <Route path="attendance" element={<ContractorAttendancePage />} />
            <Route path="equipment" element={<ContractorEquipmentPage />} />
            <Route path="payroll" element={<ContractorPayrollPage />} />
            <Route path="jobs" element={<WorkerJobsPage />} />
            <Route path="listings" element={<SellerListingsPage />} />
            <Route path="selling-orders" element={<SellerOrdersPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
          </Route>
        </Route>

        {/* Admin */}
        <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
          <Route path="/admin" element={<AppShell />}>
            <Route index element={<AdminOverviewPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="kyc" element={<AdminKycQueuePage />} />
            <Route path="marketplace" element={<AdminMarketplacePage />} />
            <Route path="reports" element={<AdminReportsPage />} />
            <Route path="safety" element={<AdminSafetyPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
