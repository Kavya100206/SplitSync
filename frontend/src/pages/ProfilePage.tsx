import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import * as groupsApi from '../api/groups';
import { extractApiError } from '../api/client';
import { PageHeader } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Avatar } from '../components/layout/Avatar';
import { LogOutIcon, ChevronRightIcon } from '../components/ui/Icons';
import type { GroupSummary } from '../types';

const TILES = [
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
  'bg-orange-100 text-orange-700',
  'bg-teal-100 text-teal-700',
  'bg-pink-100 text-pink-700',
  'bg-lime-100 text-lime-700',
  'bg-yellow-100 text-yellow-700',
];

function tileFor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return TILES[Math.abs(hash) % TILES.length];
}

export function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    groupsApi
      .listGroups()
      .then((gs) => {
        if (!cancelled) setGroups(gs);
      })
      .catch((err) => {
        if (!cancelled) setError(extractApiError(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function onLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="max-w-3xl mx-auto">
      <PageHeader title="Profile" description="Your SplitSync account." />

      {error && (
        <div className="rounded-lg bg-rose-50 ring-1 ring-rose-200 px-3 py-2 text-sm text-rose-700 mb-4">
          {error}
        </div>
      )}

      <Card className="mb-5" padding="lg">
        <div className="flex items-center gap-4">
          {user && <Avatar name={user.name} size="xl" />}
          <div className="flex-1 min-w-0">
            <p className="text-xl font-bold text-stone-900 tracking-tight">{user?.name}</p>
            <p className="text-sm text-stone-500">{user?.email}</p>
            {user && (
              <p className="text-xs text-stone-400 mt-1">
                Joined{' '}
                {new Date(user.createdAt).toLocaleDateString(undefined, {
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
            )}
          </div>
          <Button
            variant="secondary"
            size="sm"
            leading={<LogOutIcon size={13} />}
            onClick={onLogout}
          >
            Log out
          </Button>
        </div>
      </Card>

      <Card padding="none">
        <div className="px-5 py-4 border-b border-stone-100">
          <h2 className="text-base font-semibold text-stone-900 tracking-tight">Your groups</h2>
        </div>
        {groups.length === 0 ? (
          <p className="px-5 py-5 text-sm text-stone-500">You aren't in any groups yet.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {groups.map((g) => (
              <li key={g.id}>
                <Link
                  to={`/groups/${g.id}`}
                  className="flex items-center gap-3 px-5 py-3.5 hover:bg-stone-50 group"
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xs font-bold ${tileFor(g.name)}`}>
                    {g.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-stone-900 truncate tracking-tight">{g.name}</p>
                    <p className="text-xs text-stone-500">
                      {g.memberCount} {g.memberCount === 1 ? 'member' : 'members'} ·{' '}
                      {g.myRole === 'OWNER' ? 'Owner' : 'Member'}
                    </p>
                  </div>
                  <ChevronRightIcon
                    size={14}
                    className="text-stone-300 group-hover:text-stone-500"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
