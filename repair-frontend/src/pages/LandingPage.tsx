import { Link } from 'react-router-dom';
import { Wrench, Zap, Droplets, Hammer, Wind, Paintbrush, ShieldCheck, MapPin, MessageSquare } from 'lucide-react';
import { Ticket } from '../components/ui/Ticket';

const categories = [
  { label: 'Electrician', icon: Zap },
  { label: 'Plumber', icon: Droplets },
  { label: 'Carpenter', icon: Hammer },
  { label: 'AC Technician', icon: Wind },
  { label: 'Painter', icon: Paintbrush },
];

const safetyFeatures = [
  { icon: ShieldCheck, title: 'Verified workers only', body: 'Aadhaar, PAN, and trade certificates checked before anyone can accept a job.' },
  { icon: MapPin, title: 'Live job tracking', body: 'See your worker en route and on-site, with a route history saved to every booking.' },
  { icon: MessageSquare, title: 'One-tap SOS', body: 'Both sides can raise an alert that reaches trusted contacts in seconds.' },
];

export default function LandingPage() {
  return (
    <div className="bg-canvas">
      {/* Header */}
      <header className="border-b border-steel-100">
        <div className="mx-auto max-w-6xl px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2 font-display font-bold text-xl">
            <Wrench className="h-6 w-6 text-amber-600" strokeWidth={2.5} />
            Repair
          </div>
          <nav className="flex items-center gap-3">
            <Link to="/login" className="text-sm font-semibold text-ink hover:text-amber-600 px-3 py-2">
              Sign in
            </Link>
            <Link to="/register" className="btn-accent">
              Get started
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden blueprint-bg">
        <div className="mx-auto max-w-6xl px-6 py-20 lg:py-28 relative z-10">
          <div className="max-w-2xl">
            <span className="stamp stamp-amber mb-6 bg-canvas-50">Now booking in 40+ Indian cities</span>
            <h1 className="text-4xl lg:text-6xl font-bold text-canvas-50 leading-[1.05] mt-4">
              A work order for every job. A worker who shows up.
            </h1>
            <p className="mt-6 text-lg text-ink-300 max-w-lg">
              Repair connects you with verified electricians, plumbers, carpenters and contractors — booked in minutes, tracked live, paid for safely.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className="btn-accent text-base px-6 py-3">
                Book a service
              </Link>
              <Link to="/register" className="btn text-base px-6 py-3 border-2 border-ink-300 text-canvas-50 hover:bg-ink-700">
                Join as a worker
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <h2 className="text-sm font-display font-semibold uppercase tracking-wide text-steel-500 mb-6">
          Popular categories
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {categories.map(({ label, icon: Icon }) => (
            <Link
              key={label}
              to="/register"
              className="ticket flex flex-col items-center justify-center gap-2 py-8 hover:-translate-y-0.5 transition-transform"
            >
              <Icon className="h-7 w-7 text-amber-600" strokeWidth={1.75} />
              <span className="font-display font-semibold text-sm">{label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* How it works — the ticket signature element in full context */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <h2 className="text-sm font-display font-semibold uppercase tracking-wide text-steel-500 mb-6">
          How a booking works
        </h2>
        <div className="grid md:grid-cols-3 gap-6">
          <Ticket>
            <span className="font-mono text-xs text-steel-500">STEP 01</span>
            <h3 className="font-display font-semibold text-lg mt-1">Describe the job</h3>
            <p className="mt-2 text-sm text-steel-500">
              Tell us what's broken. Our AI assistant estimates a fair price before you book.
            </p>
          </Ticket>
          <Ticket>
            <span className="font-mono text-xs text-steel-500">STEP 02</span>
            <h3 className="font-display font-semibold text-lg mt-1">A worker accepts</h3>
            <p className="mt-2 text-sm text-steel-500">
              The nearest verified worker in your category gets notified and accepts your ticket.
            </p>
          </Ticket>
          <Ticket>
            <span className="font-mono text-xs text-steel-500">STEP 03</span>
            <h3 className="font-display font-semibold text-lg mt-1">Track it to done</h3>
            <p className="mt-2 text-sm text-steel-500">
              Live location, an OTP to start the job, and escrow-held payment released only on completion.
            </p>
          </Ticket>
        </div>
      </section>

      {/* Safety */}
      <section className="bg-ink-900 text-canvas-50">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="text-sm font-display font-semibold uppercase tracking-wide text-amber-500 mb-6">
            Built for peace of mind
          </h2>
          <div className="grid md:grid-cols-3 gap-8">
            {safetyFeatures.map(({ icon: Icon, title, body }) => (
              <div key={title}>
                <Icon className="h-6 w-6 text-amber-500 mb-3" strokeWidth={1.75} />
                <h3 className="font-display font-semibold text-lg">{title}</h3>
                <p className="mt-1.5 text-sm text-ink-300">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-steel-100">
        <div className="mx-auto max-w-6xl px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-steel-500">
          <div className="flex items-center gap-2 font-display font-semibold">
            <Wrench className="h-4 w-4 text-amber-600" />
            Repair
          </div>
          <p>© {new Date().getFullYear()} Repair. All jobs verified, all workers checked.</p>
        </div>
      </footer>
    </div>
  );
}
