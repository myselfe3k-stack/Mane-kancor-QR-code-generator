import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../context/UiContext';
import { Spinner } from '../components/ui';
import { cx } from '../lib/format';

const DEMO_PASSWORD = 'demo123';

const DEMO_ACCOUNTS = [
  { email: 'admin@demo.com', role: 'Admin', access: 'Everything, including admin', recommended: true },
  { email: 'qc@demo.com', role: 'QC', access: 'Generate and scan' },
];

export default function LoginPage() {
  const { user, ready, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  // Prototype: the demo password is filled in automatically.
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (ready && user) return <Navigate to="/" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/login' ? from : '/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-white">
      <header className="px-6 py-5 sm:px-10 sm:py-7">
        <img src="/brand/mane-kancor-color.png" alt="Mane Kancor" className="h-10 w-auto sm:h-12" />
      </header>

      <main className="relative z-10 flex flex-1 items-center px-6 pb-10 sm:px-10 lg:pb-48 xl:pb-52">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[1fr_420px]">
          <div className="hidden lg:block">
            <p className="text-5xl font-bold tracking-tight text-brand-700">Kancor Trace</p>
            <h1 className="mt-3 max-w-lg text-2xl font-semibold leading-snug text-slate-900">QR Code Generation and Scanning System</h1>
            <p className="mt-2 max-w-md text-base text-slate-500">Sign in to generate product labels or scan QR codes.</p>
          </div>

          <div className="w-full lg:justify-self-end">
            <div className="mb-5 lg:hidden">
              <p className="text-3xl font-bold tracking-tight text-brand-700">Kancor Trace</p>
              <h1 className="mt-1 text-lg font-semibold text-slate-900">QR Code Generation and Scanning System</h1>
              <p className="mt-1 text-sm text-slate-500">Sign in to generate product labels or scan QR codes.</p>
            </div>

            <form onSubmit={submit} className="card space-y-4 p-6 shadow-lg">
              <div className="flex items-start gap-2.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2.5 text-sm text-brand-900" role="note">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                <div className="flex-1">
                  <p>
                    <strong>Demo platform.</strong> Please sign in as <strong>Admin</strong> to explore every feature.
                  </p>
                  {email !== DEMO_ACCOUNTS[0].email && (
                    <button
                      type="button"
                      className="mt-1 text-sm font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-800"
                      onClick={() => {
                        setEmail(DEMO_ACCOUNTS[0].email);
                        setPassword(DEMO_PASSWORD);
                        setError('');
                      }}
                    >
                      Use Admin account
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="label" htmlFor="email">
                  Email
                </label>
                <input id="email" type="email" autoComplete="username" className="input input-lg" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
              </div>
              <div>
                <label className="label" htmlFor="password">
                  Password
                </label>
                <input id="password" type="password" autoComplete="current-password" className="input input-lg" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              <button className="btn btn-primary btn-lg w-full" disabled={busy}>
                {busy ? <Spinner className="text-white" /> : <LogIn className="h-5 w-5" />}
                Sign in
              </button>

              <div className="border-t border-slate-100 pt-4">
                <p className="mb-2 text-xs font-medium text-slate-500">Demo accounts — tap one to fill in the email</p>
                <div className="grid grid-cols-2 gap-2">
                  {DEMO_ACCOUNTS.map((a) => (
                    <button
                      key={a.email}
                      type="button"
                      className={cx(
                        'rounded-lg border px-3 py-2.5 text-left transition-colors',
                        email === a.email ? 'border-brand-400 bg-brand-50' : 'border-slate-200 hover:bg-slate-50',
                      )}
                      onClick={() => {
                        setEmail(a.email);
                        setPassword(DEMO_PASSWORD);
                        setError('');
                      }}
                    >
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        {a.role}
                        {a.recommended && <span className="badge bg-brand-600 px-1.5 py-0 text-[10px] text-white">Recommended</span>}
                      </span>
                      <span className="block truncate font-mono text-xs text-slate-500">{a.email}</span>
                    </button>
                  ))}
                </div>
              </div>
            </form>
          </div>
        </div>
      </main>

      {/* Brand poster pinned to the bottom-right corner (wide screens only, so it never covers the form) */}
      <img src="/brand/mane-kancor.png" alt="Mane Kancor" className="pointer-events-none absolute bottom-0 right-12 hidden h-44 w-auto lg:block xl:right-16 xl:h-48" />
    </div>
  );
}
