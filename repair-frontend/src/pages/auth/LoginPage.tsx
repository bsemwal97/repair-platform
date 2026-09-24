import { FormEvent, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../hooks/redux';
import { loginUser } from '../../store/slices/authSlice';
import { Input, Button } from '../../components/ui/Form';
import { roleHome } from '../../lib/roleHome';

export default function LoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { status, error } = useAppSelector((s) => s.auth);

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ phone?: string; password?: string }>({});

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const errs: typeof fieldErrors = {};
    if (!/^[6-9]\d{9}$/.test(phone)) errs.phone = 'Enter a valid 10-digit Indian mobile number';
    if (!password) errs.password = 'Password is required';
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;

    const result = await dispatch(loginUser({ phone, password }));
    if (loginUser.fulfilled.match(result)) {
      const from = (location.state as { from?: { pathname: string } })?.from?.pathname;
      navigate(from || roleHome(result.payload.role), { replace: true });
    }
  }

  return (
    <div className="min-h-screen bg-canvas flex">
      <div className="hidden lg:flex lg:w-1/2 blueprint-bg relative overflow-hidden">
        <div className="relative z-10 flex flex-col justify-between p-12 text-canvas-50 w-full">
          <div className="flex items-center gap-2 font-display font-bold text-xl">
            <Wrench className="h-6 w-6 text-amber-500" strokeWidth={2.5} />
            Repair
          </div>
          <div>
            <p className="font-display text-3xl leading-tight max-w-md">
              Every job starts with a ticket. Every ticket ends with a job done right.
            </p>
            <p className="mt-4 text-ink-300 max-w-sm text-sm">
              Verified electricians, plumbers, carpenters and more — booked, tracked, and paid for safely, all in one place.
            </p>
          </div>
          <p className="text-xs text-ink-300">Trusted by customers and tradespeople across India</p>
        </div>
      </div>

      <div className="flex w-full lg:w-1/2 items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-2 font-display font-bold text-xl mb-8">
            <Wrench className="h-6 w-6 text-amber-600" strokeWidth={2.5} />
            Repair
          </div>

          <h1 className="text-2xl font-bold mb-1">Welcome back</h1>
          <p className="text-steel-500 text-sm mb-8">Sign in to manage your bookings.</p>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Mobile number"
              type="tel"
              inputMode="numeric"
              placeholder="98765 43210"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              error={fieldErrors.phone}
              autoComplete="tel"
            />
            <Input
              label="Password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErrors.password}
              autoComplete="current-password"
            />

            {error && (
              <div className="rounded-lg bg-signal-50 border border-signal-500/30 px-3.5 py-2.5 text-sm text-signal-700">
                {error}
              </div>
            )}

            <Button type="submit" variant="accent" className="w-full" loading={status === 'loading'}>
              Sign in
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-steel-500">
            New to Repair?{' '}
            <Link to="/register" className="font-semibold text-ink hover:text-amber-600">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
