import { ReactNode, useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  Wrench, LayoutGrid, CalendarClock, MessageSquare, Bell, User as UserIcon,
  LogOut, ShoppingBag, Users, Shield, BarChart3, Menu, X, ShieldAlert,
  ClipboardCheck, IndianRupee,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../hooks/redux';
import { logoutUser } from '../../store/slices/authSlice';
import { fetchUnreadCount } from '../../store/slices/notificationSlice';
import { Role } from '../../types';
import { roleHome } from '../../lib/roleHome';
import { ChatbotWidget } from '../ui/ChatbotWidget';
import { ErrorBoundary } from '../ErrorBoundary';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutGrid;
}

const navByRole: Record<Role, NavItem[]> = {
  CUSTOMER: [
    { to: '/app', label: 'Overview', icon: LayoutGrid },
    { to: '/app/bookings', label: 'My Bookings', icon: CalendarClock },
    { to: '/app/marketplace', label: 'Marketplace', icon: ShoppingBag },
    { to: '/app/messages', label: 'Messages', icon: MessageSquare },
    { to: '/app/safety', label: 'Safety', icon: ShieldAlert },
  ],
  WORKER: [
    { to: '/worker', label: 'Overview', icon: LayoutGrid },
    { to: '/worker/jobs', label: 'Jobs', icon: CalendarClock },
    { to: '/worker/messages', label: 'Messages', icon: MessageSquare },
    { to: '/worker/listings', label: 'My Listings', icon: ShoppingBag },
    { to: '/worker/profile', label: 'Profile', icon: UserIcon },
    { to: '/worker/safety', label: 'Safety', icon: ShieldAlert },
  ],
  CONTRACTOR: [
    { to: '/contractor', label: 'Overview', icon: LayoutGrid },
    { to: '/contractor/team', label: 'Team', icon: Users },
    { to: '/contractor/attendance', label: 'Attendance', icon: ClipboardCheck },
    { to: '/contractor/equipment', label: 'Equipment', icon: Wrench },
    { to: '/contractor/payroll', label: 'Payroll', icon: IndianRupee },
    { to: '/contractor/jobs', label: 'Jobs', icon: CalendarClock },
    { to: '/contractor/listings', label: 'My Listings', icon: ShoppingBag },
  ],
  COMPANY: [
    { to: '/contractor', label: 'Overview', icon: LayoutGrid },
    { to: '/contractor/team', label: 'Team', icon: Users },
    { to: '/contractor/attendance', label: 'Attendance', icon: ClipboardCheck },
    { to: '/contractor/equipment', label: 'Equipment', icon: Wrench },
    { to: '/contractor/payroll', label: 'Payroll', icon: IndianRupee },
    { to: '/contractor/jobs', label: 'Jobs', icon: CalendarClock },
    { to: '/contractor/listings', label: 'My Listings', icon: ShoppingBag },
  ],
  LABOUR_SUPPLIER: [
    { to: '/contractor', label: 'Overview', icon: LayoutGrid },
    { to: '/contractor/team', label: 'Team', icon: Users },
    { to: '/contractor/attendance', label: 'Attendance', icon: ClipboardCheck },
    { to: '/contractor/payroll', label: 'Payroll', icon: IndianRupee },
    { to: '/contractor/jobs', label: 'Jobs', icon: CalendarClock },
    { to: '/contractor/listings', label: 'My Listings', icon: ShoppingBag },
  ],
  ADMIN: [
    { to: '/admin', label: 'Overview', icon: BarChart3 },
    { to: '/admin/users', label: 'Users', icon: Users },
    { to: '/admin/kyc', label: 'KYC Queue', icon: Shield },
    { to: '/admin/marketplace', label: 'Marketplace', icon: ShoppingBag },
    { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
    { to: '/admin/safety', label: 'Safety', icon: ShieldAlert },
  ],
};

export function AppShell() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAppSelector((s) => s.auth);
  const unreadCount = useAppSelector((s) => s.notifications.unreadCount);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    dispatch(fetchUnreadCount());
  }, [dispatch]);

  if (!user) return null;
  const items = navByRole[user.role];

  async function handleLogout() {
    await dispatch(logoutUser());
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-canvas flex">
      {/* Sidebar - desktop */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-steel-100 bg-white">
        <SidebarContent items={items} onLogout={handleLogout} user={user} />
      </aside>

      {/* Sidebar - mobile drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="absolute inset-0 bg-ink-900/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 bg-white h-full flex flex-col">
            <button className="absolute top-4 right-4 p-1" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            <SidebarContent items={items} onLogout={handleLogout} user={user} />
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="h-16 border-b border-steel-100 bg-white flex items-center justify-between px-4 lg:px-6 shrink-0">
          <button className="lg:hidden p-1" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-4">
            <button
              className="relative p-2 text-steel-500 hover:text-ink"
              aria-label="Notifications"
              onClick={() => navigate(`${roleHome(user.role)}/notifications`)}
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-signal-500" />
              )}
            </button>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-full bg-ink text-canvas flex items-center justify-center text-xs font-display font-semibold">
                {user.fullName.slice(0, 1).toUpperCase()}
              </div>
              <span className="hidden sm:block text-sm font-medium">{user.fullName}</span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 overflow-y-auto">
          <ErrorBoundary key={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>

      <ChatbotWidget />
    </div>
  );
}

function SidebarContent({ items, onLogout, user }: { items: NavItem[]; onLogout: () => void; user: { fullName: string; role: Role } }) {
  return (
    <>
      <div className="h-16 flex items-center px-6 border-b border-steel-100 shrink-0">
        <div className="flex items-center gap-2 font-display font-bold text-lg">
          <Wrench className="h-5 w-5 text-amber-600" strokeWidth={2.5} />
          Repair
        </div>
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/app' || to === '/worker' || to === '/contractor' || to === '/admin'}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive ? 'bg-ink text-canvas' : 'text-steel-700 hover:bg-steel-50'
              }`
            }
          >
            <Icon className="h-4.5 w-4.5" strokeWidth={2} />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="p-3 border-t border-steel-100">
        <p className="px-3 text-xs text-steel-500 mb-2">{roleLabel(user.role)}</p>
        <button
          onClick={onLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-steel-700 hover:bg-steel-50"
        >
          <LogOut className="h-4.5 w-4.5" strokeWidth={2} />
          Sign out
        </button>
      </div>
    </>
  );
}

function roleLabel(role: Role): string {
  const map: Record<Role, string> = {
    CUSTOMER: 'Customer account',
    WORKER: 'Worker account',
    CONTRACTOR: 'Contractor account',
    COMPANY: 'Company account',
    LABOUR_SUPPLIER: 'Labour supplier account',
    ADMIN: 'Admin account',
  };
  return map[role];
}

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-6">
      <h1 className="text-xl font-bold">{title}</h1>
      {action}
    </div>
  );
}
