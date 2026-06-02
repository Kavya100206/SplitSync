import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import * as groupsApi from '../api/groups';
import * as settlementsApi from '../api/settlements';
import { extractApiError } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import { PageHeader } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { ScaleIcon } from '../components/ui/Icons';
import { formatAmount, formatCurrency } from '../lib/currency';
import { Avatar } from '../components/layout/Avatar';
import type { Balances, GroupDetail, GroupSummary } from '../types';

type Row = {
  group: GroupSummary;
  detail: GroupDetail;
  balances: Balances;
};

export function BalancesPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    groupsApi
      .listGroups()
      .then(async (gs) => {
        const data = await Promise.all(
          gs.map(async (g) => {
            const [detail, balances] = await Promise.all([
              groupsApi.getGroup(g.id),
              settlementsApi.getBalances(g.id),
            ]);
            return { group: g, detail, balances };
          }),
        );
        if (!cancelled) setRows(data);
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
    let owe = 0;
    let owed = 0;
    for (const r of rows) {
      const my = r.balances.net.find((n) => n.userId === user?.id)?.balance ?? 0;
      if (my > 0) owed += my;
      else if (my < 0) owe += -my;
    }
    return { owe, owed, net: owed - owe };
  }, [rows, user?.id]);

  return (
    <div className="max-w-5xl mx-auto">
      <PageHeader
        title="Balances"
        description="What you owe and what you're owed, across every group."
      />

      {error && (
        <div className="rounded-lg bg-rose-50 ring-1 ring-rose-200 px-3 py-2 text-sm text-rose-700 mb-4">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
        <div className="rounded-2xl bg-emerald-50 ring-1 ring-emerald-100 p-6">
          <p className="text-sm font-medium text-emerald-700">You are owed</p>
          <p className="mt-2 text-4xl font-bold text-emerald-700 tabular-nums tracking-tight">
            {loading ? '—' : formatCurrency(totals.owed)}
          </p>
          <p className="mt-1.5 text-sm text-emerald-700/70">Coming back to you</p>
        </div>
        <div className="rounded-2xl bg-orange-50 ring-1 ring-orange-100 p-6">
          <p className="text-sm font-medium text-orange-700">You owe</p>
          <p className="mt-2 text-4xl font-bold text-orange-700 tabular-nums tracking-tight">
            {loading ? '—' : formatCurrency(totals.owe)}
          </p>
          <p className="mt-1.5 text-sm text-orange-700/70">Outstanding payments</p>
        </div>
      </div>

      {loading && (
        <Card>
          <p className="text-sm text-stone-400">Loading…</p>
        </Card>
      )}

      {!loading && rows.length === 0 && (
        <Card padding="none">
          <EmptyState
            icon={<ScaleIcon size={22} />}
            title="No balances to show"
            description="Join or create a group and add an expense to see balances here."
            action={
              <Link to="/groups">
                <Button>Go to groups</Button>
              </Link>
            }
          />
        </Card>
      )}

      {!loading && rows.length > 0 && (
        <div className="space-y-4">
          {rows.map((row) => {
            const myNet = row.balances.net.find((n) => n.userId === user?.id)?.balance ?? 0;
            const myDebts = row.balances.pairwise.filter((p) => p.from === user?.id);
            const myCredits = row.balances.pairwise.filter((p) => p.to === user?.id);
            const nameOf = (uid: string) =>
              row.detail.members.find((m) => m.userId === uid)?.user.name ?? 'Unknown';
            return (
              <Card key={row.group.id} padding="none">
                <div className="px-5 py-4 flex items-center justify-between border-b border-stone-100">
                  <div className="min-w-0">
                    <Link
                      to={`/groups/${row.group.id}`}
                      className="text-base font-bold text-stone-900 hover:text-emerald-700 truncate block tracking-tight"
                    >
                      {row.group.name}
                    </Link>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {row.group.memberCount}{' '}
                      {row.group.memberCount === 1 ? 'member' : 'members'}
                    </p>
                  </div>
                  <span
                    className={`text-base font-bold tabular-nums px-3 py-1 rounded-full ${
                      myNet > 0
                        ? 'bg-emerald-50 text-emerald-700'
                        : myNet < 0
                          ? 'bg-orange-50 text-orange-700'
                          : 'bg-stone-100 text-stone-500'
                    }`}
                  >
                    {myNet === 0
                      ? 'Settled'
                      : myNet > 0
                        ? `+${formatAmount(myNet)}`
                        : `-${formatAmount(-myNet)}`}
                  </span>
                </div>
                {(myDebts.length > 0 || myCredits.length > 0) && (
                  <ul className="divide-y divide-stone-100 px-5">
                    {myCredits.map((p) => (
                      <li
                        key={`c-${p.from}`}
                        className="flex items-center gap-3 py-3"
                      >
                        <Avatar name={nameOf(p.from)} size="sm" />
                        <span className="flex-1 text-sm text-stone-700 truncate">
                          <span className="font-semibold text-stone-900">{nameOf(p.from)}</span> owes you
                        </span>
                        <span className="text-sm text-emerald-700 font-bold tabular-nums">
                          {formatCurrency(p.amount)}
                        </span>
                      </li>
                    ))}
                    {myDebts.map((p) => (
                      <li
                        key={`d-${p.to}`}
                        className="flex items-center gap-3 py-3"
                      >
                        <Avatar name={nameOf(p.to)} size="sm" />
                        <span className="flex-1 text-sm text-stone-700 truncate">
                          You owe <span className="font-semibold text-stone-900">{nameOf(p.to)}</span>
                        </span>
                        <span className="text-sm text-orange-700 font-bold tabular-nums">
                          {formatCurrency(p.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {myDebts.length === 0 && myCredits.length === 0 && (
                  <p className="px-5 py-3 text-sm text-stone-500">All settled up in this group.</p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
