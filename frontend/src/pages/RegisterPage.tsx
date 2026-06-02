import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { extractApiError } from '../api/client';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';

export function RegisterPage() {
  const { user, register, loading } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register(name, email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-stone-50 px-4 relative overflow-hidden">
      <div
        className="absolute -top-20 left-1/2 -translate-x-1/2 w-[700px] h-[400px] rounded-full bg-emerald-100/50 blur-3xl -z-0"
        aria-hidden
      />
      <div className="w-full max-w-sm relative z-10">
        <div className="flex items-center justify-center gap-2.5 mb-6">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white flex items-center justify-center shadow-sm shadow-emerald-600/30">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <path d="M5 9h14" />
              <path d="M5 15h14" />
            </svg>
          </div>
          <span className="font-bold text-stone-900 text-xl tracking-tight">SplitSync</span>
        </div>

        <div className="bg-white rounded-2xl ring-1 ring-stone-200 p-6 shadow-sm">
          <h1 className="text-lg font-bold text-stone-900 tracking-tight">Create your account</h1>
          <p className="mt-1 text-sm text-stone-500">
            Track shared expenses with the people you live, travel, and split with.
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-3">
            <Input
              label="Name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
            />
            <Input
              label="Email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
            <Input
              label="Password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              hint="At least 8 characters."
              autoComplete="new-password"
            />

            {error && (
              <div className="rounded-lg bg-rose-50 ring-1 ring-rose-200 px-3 py-2 text-sm text-rose-700">
                {error}
              </div>
            )}

            <Button type="submit" disabled={submitting} className="w-full mt-2" size="lg">
              {submitting ? 'Creating account…' : 'Create account'}
            </Button>
          </form>

          <p className="mt-6 text-sm text-stone-600 text-center">
            Already have an account?{' '}
            <Link to="/login" className="text-emerald-700 font-semibold hover:text-emerald-800">
              Log in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
