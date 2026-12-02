import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { KeyRound, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useUi, errorMessage } from '../context/UiContext';
import * as api from '../mock/api';
import { KancorLogo, ManeLogo } from '../components/Layout';
import { Loading, Spinner } from '../components/ui';
import { cx } from '../lib/format';

export default function ChangePasswordPage() {
  const { user, ready, refresh, logout } = useAuth();
  const { toast } = useUi();
  const navigate = useNavigate();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!ready) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  const forced = user.mustChangePassword;

  const rules = [
    { ok: next.length >= 8, text: 'At least 8 characters' },
    { ok: /[A-Za-z]/.test(next) && /\d/.test(next), text: 'Letters and numbers' },
    { ok: !!next && next === confirmPw, text: 'Both new passwords match' },
  ];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (next !== confirmPw) return setError('The new passwords do not match.');
    setBusy(true);
    try {
      await api.changePassword(current, next);
      await refresh();
      toast.success('Your password has been changed');
      navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-brand-gradient flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center text-white">
          <div className="rounded-2xl bg-white px-6 py-4 shadow-lg">
            <KancorLogo className="h-9 w-auto" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold">{forced ? 'Set your password' : 'Change password'}</h1>
          <p className="mt-1 text-sm text-white/80">
            {forced ? `Welcome, ${user.name.split(' ')[0]}. You signed in with a temporary password — choose your own to continue.` : 'Enter your current password and choose a new one.'}
          </p>
        </div>

        <form onSubmit={submit} className="card space-y-4 border-0 p-6 shadow-xl">
          <div>
            <label className="label" htmlFor="current">
              {forced ? 'Temporary password' : 'Current password'}
            </label>
            <input id="current" type="password" autoComplete="current-password" className="input input-lg" value={current} onChange={(e) => setCurrent(e.target.value)} required autoFocus />
          </div>
          <div>
            <label className="label" htmlFor="new">
              New password
            </label>
            <input id="new" type="password" autoComplete="new-password" className="input input-lg" value={next} onChange={(e) => setNext(e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="confirm">
              Confirm new password
            </label>
            <input id="confirm" type="password" autoComplete="new-password" className="input input-lg" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} required />
          </div>
          <ul className="space-y-1 text-xs">
            {rules.map((r) => (
              <li key={r.text} className={cx('flex items-center gap-1.5', r.ok ? 'text-brand-700' : 'text-slate-400')}>
                <Check className="h-3.5 w-3.5" /> {r.text}
              </li>
            ))}
          </ul>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button className="btn btn-primary btn-lg w-full" disabled={busy || !rules.every((r) => r.ok) || !current}>
            {busy ? <Spinner className="text-white" /> : <KeyRound className="h-5 w-5" />}
            {forced ? 'Set password and continue' : 'Change password'}
          </button>
          <button type="button" className="btn btn-ghost w-full" onClick={() => (forced ? logout() : navigate(-1))}>
            {forced ? 'Log out' : 'Cancel'}
          </button>
        </form>
        <ManeLogo className="mx-auto mt-6 h-5 w-auto" />
      </div>
    </div>
  );
}
