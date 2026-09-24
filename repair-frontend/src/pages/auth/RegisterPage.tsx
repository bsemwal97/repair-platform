import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Wrench, User, HardHat, Building2 } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../hooks/redux';
import { registerUser } from '../../store/slices/authSlice';
import { Input, Button } from '../../components/ui/Form';
import { Role } from '../../types';
import { roleHome } from '../../lib/roleHome';

const roleOptions: { value: Role; label: string; blurb: string; icon: typeof User }[] = [
  { value: 'CUSTOMER', label: 'I need a service', blurb: 'Book a verified worker', icon: User },
  { value: 'WORKER', label: "I'm a tradesperson", blurb: 'Find jobs near you', icon: HardHat },
  { value: 'CONTRACTOR', label: 'I run a crew', blurb: 'Manage a team of workers', icon: Building2 },
];

export default function RegisterPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { status, error } = useAppSelector((s) => s.auth);

  const [role, setRole] = useState<Role>('CUSTOMER');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (fullName.trim().length < 2) errs.fullName = 'Enter your full name';
    if (!/^[6-9]\d{9}$/.test(phone)) errs.phone = 'Enter a valid 10-digit Indian mobile number';
    if (password.length < 8) errs.password = 'Password must be at least 8 characters';
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;

    const result = await dispatch(
      registerUser({ fullName, phone, email: email || undefined, password, role })
    );
    if (registerUser.fulfilled.match(result)) {
      navigate(roleHome(result.payload.role), { replace: true });
    }
  }

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center gap-2 font-display font-bold text-xl mb-8 w-fit">
          <Wrench className="h-6 w-6 text-amber-600" strokeWidth={2.5} />
          Repair
        </Link>

        <h1 className="text-2xl font-bold mb-1">Create your account</h1>
        <p className="text-steel-500 text-sm mb-6">Tell us what you're here to do.</p>

        <div className="grid grid-cols-3 gap-2 mb-6">
          {roleOptions.map((opt) => {
            const Icon = opt.icon;
            const active = role === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRole(opt.value)}
                className={`flex flex-col items-center gap-1.5 rounded-xl border-2 px-2 py-3 text-center transition-colors ${
                  active ? 'border-ink bg-ink text-canvas' : 'border-steel-100 bg-white text-steel-700 hover:border-steel-300'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'text-amber-500' : 'text-steel-500'}`} />
                <span className="text-xs font-semibold leading-tight">{opt.label}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            label="Full name"
            placeholder="Ravi Kumar"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={fieldErrors.fullName}
            autoComplete="name"
          />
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
            label="Email (optional)"
            type="email"
            placeholder="ravi@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
          <Input
            label="Password"
            type="password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            autoComplete="new-password"
          />

          {error && (
            <div className="rounded-lg bg-signal-50 border border-signal-500/30 px-3.5 py-2.5 text-sm text-signal-700">
              {error}
            </div>
          )}

          <Button type="submit" variant="accent" className="w-full" loading={status === 'loading'}>
            Create account
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-steel-500">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-ink hover:text-amber-600">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
