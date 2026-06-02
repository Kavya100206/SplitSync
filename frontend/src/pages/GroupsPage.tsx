import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as groupsApi from '../api/groups';
import * as expensesApi from '../api/expenses';
import { extractApiError } from '../api/client';
import { PageHeader } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { GroupForm } from '../components/GroupForm';
import { PlusIcon, UsersIcon, ReceiptIcon } from '../components/ui/Icons';
import { formatRelativeDate } from '../lib/money';
import type { GroupSummary } from '../types';

// Warm, deterministic per-group accent.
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

export function GroupsPage() {
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [expenseCounts, setExpenseCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    groupsApi
      .listGroups()
      .then(async (gs) => {
        if (cancelled) return;
        setGroups(gs);
        const counts = await Promise.all(
          gs.map((g) => expensesApi.listExpenses(g.id).then((es) => [g.id, es.length] as const)),
        );
        if (!cancelled) setExpenseCounts(Object.fromEntries(counts));
      })
      .catch((err) => {
        if (!cancelled) setError(extractApiError(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function onCreated(group: GroupSummary) {
    setGroups((prev) => [group, ...prev]);
    setExpenseCounts((prev) => ({ ...prev, [group.id]: 0 }));
    setCreating(false);
  }

  return (
    <div className="max-w-5xl mx-auto">
      <PageHeader
        title="Groups"
        description="Every group you're a member of."
        actions={
          !creating && (
            <Button leading={<PlusIcon size={14} />} onClick={() => setCreating(true)}>
              New group
            </Button>
          )
        }
      />

      {error && (
        <div className="rounded-lg bg-rose-50 ring-1 ring-rose-200 px-3 py-2 text-sm text-rose-700 mb-4">
          {error}
        </div>
      )}

      {creating && (
        <Card className="mb-5">
          <h3 className="text-base font-semibold text-stone-900 mb-3 tracking-tight">Create a group</h3>
          <GroupForm onCreated={onCreated} />
          <button
            type="button"
            onClick={() => setCreating(false)}
            className="mt-3 text-xs text-stone-500 hover:text-stone-900"
          >
            Cancel
          </button>
        </Card>
      )}

      {loading && (
        <Card>
          <p className="text-sm text-stone-400">Loading…</p>
        </Card>
      )}

      {!loading && groups.length === 0 && !creating && (
        <Card padding="none">
          <EmptyState
            icon={<UsersIcon size={22} />}
            title="No groups yet"
            description="Create your first group to start tracking expenses with friends, roommates, or travel companions."
            action={
              <Button leading={<PlusIcon size={14} />} onClick={() => setCreating(true)}>
                Create your first group
              </Button>
            }
          />
        </Card>
      )}

      {!loading && groups.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {groups.map((g) => (
            <GroupCard key={g.id} group={g} expenseCount={expenseCounts[g.id]} />
          ))}
        </div>
      )}
    </div>
  );
}

function GroupCard({ group, expenseCount }: { group: GroupSummary; expenseCount: number | undefined }) {
  return (
    <Link to={`/groups/${group.id}`} className="block group">
      <div className="bg-white rounded-2xl ring-1 ring-stone-200/70 shadow-sm shadow-stone-200/40 hover:shadow-md hover:ring-stone-300 transition-all p-5">
        <div className="flex items-start justify-between mb-4">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center text-base font-bold ${tileFor(group.name)}`}
          >
            {group.name.slice(0, 2).toUpperCase()}
          </div>
          {group.myRole === 'OWNER' && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700">
              OWNER
            </span>
          )}
        </div>
        <h3 className="text-base font-bold text-stone-900 truncate tracking-tight">
          {group.name}
        </h3>

        <div className="mt-4 pt-4 border-t border-stone-100 flex items-center justify-between text-xs">
          <div className="flex items-center gap-4 text-stone-600">
            <span className="inline-flex items-center gap-1.5">
              <UsersIcon size={12} className="text-stone-400" />
              <span className="font-semibold text-stone-800">{group.memberCount}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ReceiptIcon size={12} className="text-stone-400" />
              <span className="font-semibold text-stone-800">{expenseCount ?? '—'}</span>
            </span>
          </div>
          <span className="text-stone-400">{formatRelativeDate(group.createdAt)}</span>
        </div>
      </div>
    </Link>
  );
}
