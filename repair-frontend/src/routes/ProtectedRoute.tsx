import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import { fetchCurrentUser } from '../store/slices/authSlice';
import { Role } from '../types';
import { Loader2 } from 'lucide-react';

export function ProtectedRoute({ allowedRoles }: { allowedRoles?: Role[] }) {
  const dispatch = useAppDispatch();
  const { user, status } = useAppSelector((s) => s.auth);
  const location = useLocation();
  const hasToken = !!localStorage.getItem('repair_access_token');

  useEffect(() => {
    if (hasToken && status === 'idle') {
      dispatch(fetchCurrentUser());
    }
  }, [hasToken, status, dispatch]);

  if (!hasToken) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (status === 'loading' || status === 'idle') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <Loader2 className="h-6 w-6 animate-spin text-ink-300" />
      </div>
    );
  }

  if (status === 'error' || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
