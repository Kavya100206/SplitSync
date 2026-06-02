import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as groupsApi from '../api/groups';
import { extractApiError } from '../api/client';
import { Button } from '../components/ui/Button';

export function InviteAcceptPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    groupsApi
      .acceptInvite(token)
      .then((group) => {
        if (!cancelled) navigate(`/groups/${group.id}`, { replace: true });
      })
      .catch((err) => {
        if (!cancelled) setError(extractApiError(err));
      });
    return () => {
      cancelled = true;
    };
  }, [token, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-stone-50 px-4">
      <div className="w-full max-w-sm bg-white rounded-2xl ring-1 ring-stone-200 p-6 text-center shadow-sm">
        <h1 className="text-base font-bold text-stone-900 tracking-tight">Joining group…</h1>
        {!error && (
          <div className="mt-3 flex items-center justify-center gap-2 text-sm text-stone-500">
            <span className="w-3.5 h-3.5 rounded-full border-2 border-stone-300 border-t-emerald-600 animate-spin" />
            One moment
          </div>
        )}
        {error && (
          <>
            <p className="mt-3 text-sm text-rose-600">{error}</p>
            <Link to="/" className="inline-block mt-4">
              <Button variant="secondary" size="sm">Back to dashboard</Button>
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
