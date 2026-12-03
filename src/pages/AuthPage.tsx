import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../context/RouterContext';
import { api, ApiError } from '../services/api';

const DEMO_PERSONAS = [
  { id: 'usr-asha', label: 'Asha Pawar', badge: 'Verified Seller' },
  { id: 'usr-rohan', label: 'Rohan Kulkarni', badge: 'Verified Buyer' },
  { id: 'usr-neha', label: 'Neha Deshmukh', badge: 'Pending ID' },
  { id: 'usr-sahil', label: 'Sahil Verma', badge: 'Rejected ID' },
  { id: 'usr-arjun', label: 'Arjun Mehta', badge: 'Not Submitted' },
  { id: 'usr-admin-nair', label: 'P. Nair', badge: 'College Admin' },
];

export function AuthPage() {
  const { navigate, searchParams } = useRouter();
  const { refreshAuth, showToast } = useAuth();
  const nextParam = searchParams.get('next') || '';

  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const finishAuthNavigation = (role: 'student' | 'admin', serverNext?: string) => {
    if (role === 'admin') {
      navigate(nextParam.startsWith('/admin') ? nextParam : '/admin');
      return;
    }
    if (serverNext && serverNext !== '/' && serverNext.startsWith('/')) {
      navigate(serverNext);
      return;
    }
    if (nextParam && nextParam.startsWith('/') && !nextParam.startsWith('/admin')) {
      navigate(nextParam);
      return;
    }
    navigate('/dashboard');
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.login({ email, password, next: nextParam });
      await refreshAuth();
      showToast(`Signed in as ${res.user.name}.`, 'success');
      finishAuthNavigation(res.user.role, res.next);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.register({ name, email, password, phone: phone.trim() || undefined });
      await refreshAuth();
      showToast('Account created! Submit your MET student ID to start trading.', 'success');
      finishAuthNavigation(res.user.role);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to register.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async (userId: string) => {
    setError('');
    setBusy(true);
    try {
      const res = await api.demoLogin(userId);
      await refreshAuth();
      showToast(`Signed in as ${res.user.name}.`, 'success');
      finishAuthNavigation(res.user.role);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to switch demo persona.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body flex flex-col justify-between p-4 md:p-8">
      <header className="max-w-md w-full mx-auto pt-4 pb-6 flex items-center justify-between">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
          }}
          className="flex items-center gap-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded"
        >
          <span className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              recycling
            </span>
          </span>
          <span className="flex flex-col">
            <span className="font-headline text-title-lg text-on-surface leading-none">ReLoop</span>
            <span className="font-label text-label-sm text-on-surface-variant">
              MET Institute of Management
            </span>
          </span>
        </a>
        <a
          href="/browse"
          onClick={(e) => {
            e.preventDefault();
            navigate('/browse');
          }}
          className="font-label text-label-md text-primary hover:underline"
        >
          Browse as guest
        </a>
      </header>

      <main className="max-w-md w-full mx-auto my-auto flex flex-col gap-5">
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 md:p-8 flex flex-col gap-6">
          <div
            className="grid grid-cols-2 p-1 rounded bg-surface-container-low border border-outline-variant"
            role="tablist"
            aria-label="Authentication mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => {
                setMode('signin');
                setError('');
              }}
              className={`py-2 rounded font-label text-label-lg ${
                mode === 'signin'
                  ? 'bg-surface-container-lowest text-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-2 rounded font-label text-label-lg ${
                mode === 'register'
                  ? 'bg-surface-container-lowest text-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Register
            </button>
          </div>

          {error ? (
            <div className="p-3.5 rounded bg-error-container text-on-error-container text-body-sm" role="alert">
              {error}
            </div>
          ) : null}

          {mode === 'signin' ? (
            <form onSubmit={handleSignIn} className="flex flex-col gap-4">
              <div>
                <h1 className="font-headline text-headline-md text-on-surface">Welcome back</h1>
                <p className="font-body text-body-md text-on-surface-variant mt-1">
                  Sign in with your registered MET student or admin email.
                </p>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Email address</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="asha.pawar@met.edu"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-lg focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Password</span>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-lg focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors duration-state-change disabled:opacity-60"
              >
                <span>{busy ? 'Signing in...' : 'Sign In to ReLoop'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="flex flex-col gap-4">
              <div>
                <h1 className="font-headline text-headline-md text-on-surface">Create student account</h1>
                <p className="font-body text-body-md text-on-surface-variant mt-1">
                  New accounts start as Not Submitted until you upload your ID card.
                </p>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Full name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Riya Patil"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-lg focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">College</span>
                <input
                  type="text"
                  value="MET Institute of Management"
                  readOnly
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface-variant font-body text-body-lg"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Email address</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="riya.patil@met.edu"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-lg focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">
                  Mobile number (optional, 10 digits)
                </span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9820451209"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-mono text-body-lg focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Password</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={72}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 chars, 1 letter & 1 digit"
                  autoComplete="new-password"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-lg focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors duration-state-change disabled:opacity-60"
              >
                <span>{busy ? 'Creating account...' : 'Register Student Account'}</span>
              </button>
            </form>
          )}
        </section>

        {/* Campus Pilot Quick-Switch Bar for Testing Flows */}
        <section className="bg-surface-container-low border border-outline-variant rounded-md p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface">MET Pilot Demo Accounts</span>
            <span className="font-mono text-label-sm text-on-surface-variant">Quick Sign-In</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_PERSONAS.map((persona) => (
              <button
                key={persona.id}
                type="button"
                disabled={busy}
                onClick={() => handleDemoLogin(persona.id)}
                className="text-left px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant hover:border-primary transition-colors flex flex-col"
              >
                <span className="font-label text-label-md text-on-surface truncate">{persona.label}</span>
                <span className="font-body text-body-sm text-on-surface-variant truncate">{persona.badge}</span>
              </button>
            ))}
          </div>
        </section>
      </main>

      <footer className="max-w-md w-full mx-auto pt-6 pb-4 text-center">
        <p className="font-body text-body-sm text-on-surface-variant">
          Closed-loop campus pilot · MET Institute of Management
        </p>
      </footer>
    </div>
  );
}
