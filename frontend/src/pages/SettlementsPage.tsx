import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import * as groupsApi from '../api/groups';
import * as settlementsApi from '../api/settlements';
import { extractApiError } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import { PageHeader } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { StatCard } from '../components/ui/StatCard';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { ArrowRightLeftIcon, TrendingDownIcon, TrendingUpIcon } from '../components/ui/Icons';
import { formatCurrency } from '../lib/currency';
import type { GroupSummary, Settlement } from '../types';

type Row = Settlement & { groupName: string };

export function SettlementsPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    groupsApi
      .listGroups()
      .then(async (gs) => {
        if (!cancelled) setGroups(gs);
        const lists = await Promise.all(
          gs.map((g) =>
            settlementsApi.listSettlements(g.id).then((ss) =>
              ss.map((s) => ({ ...s, groupName: g.name })),
            ),
          ),
        );
        const merged = lists.flat().sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
        if (!cancelled) setRows(merged);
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

  const totals = useMemo(() => {
    let paid = 0;
    let received = 0;
    for (const s of rows) {
      if (s.fromUserId === user?.id) paid += s.amount;
      if (s.toUserId === user?.id) received += s.amount;
    }
    return { paid, received };
  }, [rows, user?.id]);

  return (
    <div className="max-w-4xl mx-auto">
      <PageHeader
        title="Settlements"
        description="Every payment recorded across your groups."
      />

      {error && (
        <div className="rounded-lg bg-rose-50 ring-1 ring-rose-200 px-3 py-2 text-sm text-rose-700 mb-4">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
        <StatCard
          tone="negative"
          label="You paid"
          value={loading ? '—' : formatCurrency(totals.paid)}
          icon={<TrendingDownIcon size={16} />}
          helper="Settlements you sent"
        />
        <StatCard
          tone="positive"
          label="You received"
          value={loading ? '—' : formatCurrency(totals.received)}
          icon={<TrendingUpIcon size={16} />}
          helper="Settlements paid to you"
        />
      </div>

      <Card padding="none">
        <div className="px-5 py-4 border-b border-stone-100">
          <h2 className="text-base font-semibold text-stone-900 tracking-tight">History</h2>
        </div>
        {loading ? (
          <p className="p-6 text-sm text-stone-400">Loading…</p>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<ArrowRightLeftIcon size={22} />}
            title="No settlements recorded"
            description="Settlements show up here whenever someone pays back a debt."
            action={
              groups.length > 0 && (
                <Link to={`/groups/${groups[0].id}`}>
                  <Button>Open a group</Button>
                </Link>
              )
            }
          />
        ) : (
          <ul className="divide-y divide-stone-100">
            {rows.map((s) => {
              const isOutbound = s.fromUserId === user?.id;
              const fromLabel = isOutbound ? 'You' : s.fromUser.name;
              const toLabel = s.toUserId === user?.id ? 'you' : s.toUser.name;
              return (
                <li key={s.id} className="flex items-center gap-3 px-5 py-3.5">
                  <span
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                      isOutbound
                        ? 'bg-orange-50 text-orange-600'
                        : 'bg-emerald-50 text-emerald-600'
                    }`}
                  >
                    <ArrowRightLeftIcon size={15} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-stone-800">
                      <span className="font-semibold">{fromLabel}</span> paid{' '}
                      <span className="font-semibold">{toLabel}</span>
                      <span className="text-stone-400"> · {s.groupName}</span>
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {new Date(s.createdAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                  <span
                    className={`text-base font-bold tabular-nums shrink-0 ${
                      isOutbound ? 'text-orange-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatCurrency(s.amount)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
